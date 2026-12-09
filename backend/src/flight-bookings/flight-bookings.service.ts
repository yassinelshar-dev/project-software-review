import {
  HttpStatus, Inject, Injectable, Logger, NotFoundException, type OnModuleInit,
} from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Model, Types, type ClientSession, type Connection, type QueryFilter } from 'mongoose';
import PDFDocument from 'pdfkit';
import {
  Airline, AirlinePolicy, Airport, ApiException, BookingStatus, CabinInventory, ErrorCode, Flight,
  FlightStatus, ModeratorAssignmentsService, NOTIFICATION_SERVICE, ProviderType,
  REFUND_PREVIEW_SERVICE, REFUND_SERVICE, UserRole, paginate,
  type AuthenticatedUser, type BookingLifecycleService, type BookingPaymentReader,
  type BookingPaymentSnapshot, type CabinClass, type ConfirmBookingInput, type FlightBookingHistoryReader,
  type FlightEventPayload, type NotificationService, type RefundPreview, type RefundPreviewService,
  type RefundService, type ReleaseInventoryInput, type UpcomingConfirmedBookingsChecker,
} from './flight-bookings.imports.js';
import { FlightBooking, type FlightBookingDocument } from './schemas/flight-booking.schema.js';
import {
  BookingRequestDto, FlightBookingsQueryDto, ListMyBookingsQueryDto,
} from './dto/flight-booking.dto.js';
import {
  formatLocal, generateBookingReference, round2, toCsv, type CsvValue,
} from './flight-bookings.utils.js';
import {
  ageOn, baggageRules, checkComposition, localDate, passengerTypeFor, priceTrip, type PassengerType,
} from './trip-rules.js';
import { PLATFORM_CURRENCY } from '../common/constants/currencies.js'; // PAY-04
import type { ChangeSeatsDto } from './dto/seat.dto.js';
import { SeatsService } from './seats.service.js';
import { CHANGE_AS_BOOKING_STATUS, FlightChangesService } from './flight-changes.service.js';

export const HOLD_MINUTES = 10; // FLT-22
const MAX_ACTIVE_HOLDS_PER_USER = 3; // stops one user from hoarding seats

type LoadedSegment = Awaited<ReturnType<FlightBookingsService['loadSegment']>>;

/** The (flight, cabin) pairs a booking holds seats on: the outbound flight and, for round trips, the return flight. */
function segmentKeys(b: {
  flightId: Types.ObjectId;
  cabinClass: CabinClass;
  returnSegment?: { flightId: Types.ObjectId; cabinClass: CabinClass } | null;
}): { flightId: Types.ObjectId; cabinClass: CabinClass }[] {
  const keys = [{ flightId: b.flightId, cabinClass: b.cabinClass }];
  if (b.returnSegment) keys.push({ flightId: b.returnSegment.flightId, cabinClass: b.returnSegment.cabinClass });
  return keys;
}

/** Bookings that use a flight as outbound OR as return flight (FLT-12). */
function usesFlight(flightId: Types.ObjectId | string): QueryFilter<FlightBooking> {
  return { $or: [{ flightId }, { 'returnSegment.flightId': flightId }] };
}

@Injectable()
export class FlightBookingsService
  implements
    BookingLifecycleService,
    UpcomingConfirmedBookingsChecker,
    BookingPaymentReader,
    FlightBookingHistoryReader,
    OnModuleInit
{
  private readonly logger = new Logger(FlightBookingsService.name);

  constructor(
    @InjectModel(FlightBooking.name) private readonly bookings: Model<FlightBooking>,
    @InjectModel(Flight.name) private readonly flights: Model<Flight>,
    @InjectModel(CabinInventory.name) private readonly cabins: Model<CabinInventory>,
    @InjectModel(AirlinePolicy.name) private readonly policies: Model<AirlinePolicy>,
    @InjectModel(Airline.name) private readonly airlines: Model<Airline>,
    @InjectModel(Airport.name) private readonly airports: Model<Airport>,
    @InjectConnection() private readonly connection: Connection,
    @Inject(NOTIFICATION_SERVICE) private readonly notifications: NotificationService,
    private readonly moduleRef: ModuleRef,
    private readonly moderators: ModeratorAssignmentsService,
    private readonly seats: SeatsService, // FLT-28 (bonus, Youssef Khafagy)
    private readonly changes: FlightChangesService, // FLT-27 (bonus, Youssef Khafagy)
  ) {}

  // Resolved lazily (at call time) to avoid a circular dependency with Youssef's refunds module.
  private get refunds(): RefundService {
    return this.moduleRef.get<RefundService>(REFUND_SERVICE, { strict: false });
  }
  private get refundPreviews(): RefundPreviewService {
    return this.moduleRef.get<RefundPreviewService>(REFUND_PREVIEW_SERVICE, { strict: false });
  }

  /**
   * Bookings made before round trips existed have no tripEndsAt. For them the trip ends at the
   * (only) departure, so fill it in once. Adds a missing field only; safe to run again.
   */
  async onModuleInit(): Promise<void> {
    try {
      const legacy = await this.bookings.find({ tripEndsAt: { $exists: false } }).select('departureTime').lean();
      for (const b of legacy)
        await this.bookings.updateOne({ _id: b._id }, { tripEndsAt: b.departureTime }, { timestamps: false });
      if (legacy.length) this.logger.log(`Filled tripEndsAt on ${legacy.length} older flight booking(s)`);
    } catch (e) {
      this.logger.warn(`Could not fill tripEndsAt on older bookings: ${(e as Error).message}`);
    }
  }

  // ------------------------------------------------------------------ helpers

  private async inTransaction<T>(work: (s: ClientSession) => Promise<T>): Promise<T> {
    const session = await this.connection.startSession();
    try {
      let result!: T;
      await session.withTransaction(async () => {
        result = await work(session);
      });
      return result;
    } finally {
      await session.endSession();
    }
  }

  private async timeZones(codes: string[]): Promise<Map<string, string>> {
    // Assumes the Airport _id is the IATA code and the field is `timeZone`; adjust if Yassin's schema differs.
    const rows = await this.airports.find({ _id: { $in: codes } }).lean();
    return new Map(rows.map((a) => [String(a._id), a.timeZone]));
  }

  /** Adds the airports' time zones to bookings (GEN-06), for the outbound and the return flight. */
  private async withZones<
    T extends {
      departureAirport: string;
      arrivalAirport: string;
      returnSegment?: { departureAirport: string; arrivalAirport: string } | null;
    },
  >(items: T[]) {
    const codes = new Set<string>();
    for (const b of items) {
      codes.add(b.departureAirport);
      codes.add(b.arrivalAirport);
      if (b.returnSegment) {
        codes.add(b.returnSegment.departureAirport);
        codes.add(b.returnSegment.arrivalAirport);
      }
    }
    const zones = await this.timeZones([...codes]);
    return items.map((b) => {
      const withZone = Object.assign({}, b, {
        departureTimeZone: zones.get(b.departureAirport) ?? null,
        arrivalTimeZone: zones.get(b.arrivalAirport) ?? null,
      });
      if (!b.returnSegment) return withZone;
      return Object.assign(withZone, {
        returnSegment: Object.assign({}, b.returnSegment, {
          departureTimeZone: zones.get(b.returnSegment.departureAirport) ?? null,
          arrivalTimeZone: zones.get(b.returnSegment.arrivalAirport) ?? null,
        }),
      });
    });
  }

  // ---------------------------------------- FLT-11/FLT-12: one flight, checked

  /** Loads a flight with its airline, cabin and policy and rejects anything that cannot be booked now. */
  async loadSegment(flightId: string, cabinClass: CabinClass) {
    const flight = await this.flights.findById(flightId).lean();
    if (!flight) throw new NotFoundException('Flight not found');
    // FLT-30: only Scheduled flights that have not departed are bookable
    if (flight.status !== FlightStatus.SCHEDULED || flight.departureTime <= new Date())
      throw new ApiException(HttpStatus.BAD_REQUEST, ErrorCode.FLIGHT_NOT_BOOKABLE, `Flight ${flight.flightNumber} cannot be booked`);

    const airline = await this.airlines.findById(flight.airlineId).lean();
    if (!airline || airline.status !== 'active')
      throw new ApiException(HttpStatus.BAD_REQUEST, ErrorCode.AIRLINE_INACTIVE, 'This airline is not accepting bookings');

    const cabin = await this.cabins.findOne({ flightId: flight._id, cabinClass }).lean();
    if (!cabin) throw new NotFoundException(`Flight ${flight.flightNumber} has no ${cabinClass} cabin`);

    const policy = await this.policies.findOne({ airlineId: flight.airlineId }).lean();
    return { flight, airline, cabin, policy };
  }

  /** FLT-12(a): the return flight must be a different flight on the reverse route, departing after the outbound arrives (UTC). */
  private checkRoundTrip(outbound: LoadedSegment['flight'], inbound: LoadedSegment['flight']) {
    const bad = (message: string) =>
      new ApiException(HttpStatus.BAD_REQUEST, ErrorCode.FLIGHT_NOT_BOOKABLE, message);
    if (String(outbound._id) === String(inbound._id)) throw bad('The return flight must be a different flight');
    if (inbound.departureAirport !== outbound.arrivalAirport || inbound.arrivalAirport !== outbound.departureAirport)
      throw bad('The return flight must fly the reverse route of the outbound flight');
    if (inbound.departureTime <= outbound.arrivalTime)
      throw bad('The return flight must depart after the outbound flight arrives');
  }

  // -------------------------------------------- FLT-19 / FLT-21: price + validate

  /** Validates everything and prices the trip. Reserves nothing. */
  async quote(dto: BookingRequestDto) {
    const outbound = await this.loadSegment(dto.flightId, dto.cabinClass);
    let inbound: LoadedSegment | null = null;
    if (dto.returnFlightId) {
      inbound = await this.loadSegment(dto.returnFlightId, dto.cabinClass);
      this.checkRoundTrip(outbound.flight, inbound.flight);
    }
    const segments = inbound ? [outbound, inbound] : [outbound];

    // FLT-12(b): the passenger type comes from the date of birth on the outbound departure date (local, GEN-06)
    const zones = await this.timeZones([outbound.flight.departureAirport]);
    const travelDate = localDate(outbound.flight.departureTime, zones.get(outbound.flight.departureAirport));
    // FLT-08/FLT-19: extra bags apply to every flight of the trip
    const bags = baggageRules(segments.map((s) => s.policy));

    const seen = new Set<string>();
    const people = dto.passengers.map((p) => {
      const passportNumber = p.passportNumber.toUpperCase();
      if (seen.has(passportNumber))
        throw new ApiException(HttpStatus.BAD_REQUEST, ErrorCode.INVALID_PASSENGERS, `Duplicate passport/ID: ${passportNumber}`);
      seen.add(passportNumber);
      const dateOfBirth = new Date(p.dateOfBirth);
      if (dateOfBirth > new Date())
        throw new ApiException(HttpStatus.BAD_REQUEST, ErrorCode.INVALID_PASSENGERS, `Date of birth is in the future: ${p.fullName}`);
      const extraBags = p.extraBags ?? 0;
      if (extraBags > bags.max)
        throw new ApiException(HttpStatus.BAD_REQUEST, ErrorCode.INVALID_PASSENGERS,
          `${p.fullName}: at most ${bags.max} extra bag(s) allowed for this trip`);
      const type: PassengerType = passengerTypeFor(ageOn(dateOfBirth, travelDate));
      if (type === 'infant' && p.seatNumber)
        throw new ApiException(HttpStatus.BAD_REQUEST, ErrorCode.INVALID_PASSENGERS,
          `${p.fullName} is an infant (under 2) and travels without a seat`);
      return {
        fullName: p.fullName, dateOfBirth, passportNumber, type, extraBags,
        baggageFee: round2(extraBags * bags.price),
        ...(p.seatNumber ? { seatNumber: p.seatNumber } : {}),
      };
    });
    const problem = checkComposition(people.map((p) => p.type));
    if (problem) throw new ApiException(HttpStatus.BAD_REQUEST, ErrorCode.INVALID_PASSENGERS, problem);

    // Adults and children take a seat, infants do not (FLT-12(b)); every flight of the trip needs enough seats.
    const seated = people.filter((p) => p.type !== 'infant').length;
    for (const s of segments)
      if (s.cabin.seatCount - s.cabin.bookedSeats - s.cabin.heldSeats < seated)
        throw new ApiException(HttpStatus.CONFLICT, ErrorCode.SEATS_UNAVAILABLE,
          `Not enough seats left in ${dto.cabinClass} on flight ${s.flight.flightNumber}`);

    // FLT-28 (bonus): chosen seats must exist and be free on the outbound flight. Seat choice for the
    // return flight is not part of this change (those seats are only counted, not numbered).
    await this.seats.checkChoices(
      outbound.flight._id,
      dto.cabinClass,
      outbound.cabin.seatCount,
      dto.passengers.filter((_, i) => people[i].type !== 'infant'),
    );

    const pricing = priceTrip(people, outbound.cabin.price, inbound?.cabin.price ?? 0);
    return { outbound, inbound, segments, people, seated, pricing };
  }

  /** The summary shown before payment (FLT-21), also returned after a hold. */
  private async describeTrip(args: {
    segments: {
      flightNumber: string; from: string; to: string; departureTime: Date; arrivalTime: Date;
      cabinClass: string; pricePerSeat: number;
    }[];
    passengers: {
      fullName: string; dateOfBirth: Date; passportNumber: string; type: PassengerType;
      extraBags: number; baggageFee: number; fare: number;
    }[];
    seatCount: number;
    baggageTotal: number;
    totalAmount: number;
  }) {
    const zones = await this.timeZones([...new Set(args.segments.flatMap((s) => [s.from, s.to]))]);
    const local = (d: Date, code: string) => {
      const zone = zones.get(code);
      return zone ? formatLocal(d, zone) : d.toISOString();
    };
    const segments = args.segments.map((s) => ({
      flightNumber: s.flightNumber, from: s.from, to: s.to,
      departureLocal: local(s.departureTime, s.from), arrivalLocal: local(s.arrivalTime, s.to),
      cabinClass: s.cabinClass, pricePerSeat: s.pricePerSeat,
    }));
    const first = segments[0];
    return {
      tripType: segments.length > 1 ? ('round-trip' as const) : ('one-way' as const),
      segments,
      // the outbound flight again, in the fields older clients read
      flightNumber: first.flightNumber, from: first.from, to: first.to,
      departureLocal: first.departureLocal, arrivalLocal: first.arrivalLocal,
      cabinClass: first.cabinClass, pricePerSeat: first.pricePerSeat,
      seatCount: args.seatCount, passengers: args.passengers,
      baggageTotal: args.baggageTotal, totalAmount: args.totalAmount, currency: PLATFORM_CURRENCY,
    };
  }

  /** POST /flight-bookings : summary only, reserves nothing. */
  async summary(dto: BookingRequestDto) {
    const q = await this.quote(dto);
    return this.describeTrip({
      segments: q.segments.map((s) => ({
        flightNumber: s.flight.flightNumber, from: s.flight.departureAirport, to: s.flight.arrivalAirport,
        departureTime: s.flight.departureTime, arrivalTime: s.flight.arrivalTime,
        cabinClass: dto.cabinClass, pricePerSeat: s.cabin.price,
      })),
      passengers: q.pricing.passengers, seatCount: q.seated,
      baggageTotal: q.pricing.baggageTotal, totalAmount: q.pricing.totalAmount,
    });
  }

  // ------------------------------------------------------ FLT-22: atomic hold

  /** POST /flight-bookings/hold : both flights of a round trip are held in ONE transaction. */
  async hold(userId: string, dto: BookingRequestDto) {
    const q = await this.quote(dto);
    const active = await this.bookings.countDocuments({
      userId, status: BookingStatus.PENDING_PAYMENT, holdExpiresAt: { $gt: new Date() },
    });
    if (active >= MAX_ACTIVE_HOLDS_PER_USER)
      throw new ApiException(HttpStatus.CONFLICT, ErrorCode.TOO_MANY_HOLDS,
        'You already have active seat holds. Pay for one or wait for it to expire.');

    const booking = await this.inTransaction(async (session) => {
      const reserved: { flight: Flight & { _id: Types.ObjectId }; cabin: CabinInventory }[] = [];
      for (const s of q.segments) {
        // (1) the flight must still be Scheduled. The $inc touches the flight so a simultaneous
        //     cancel/schedule change conflicts with this transaction (Yassin's inventoryRevision).
        const flight = await this.flights.findOneAndUpdate(
          { _id: s.flight._id, status: FlightStatus.SCHEDULED, departureTime: { $gt: new Date() } },
          { $inc: { bookingCount: 1, inventoryRevision: 1 } },
          { session, returnDocument: 'after' },
        );
        if (!flight)
          throw new ApiException(HttpStatus.BAD_REQUEST, ErrorCode.FLIGHT_NOT_BOOKABLE,
            `Flight ${s.flight.flightNumber} cannot be booked`);

        // (2) ONE atomic update per flight: the filter checks capacity, the $inc reserves it.
        //     If the second flight fails, the whole transaction (including the first flight) is undone.
        const cabin = await this.cabins.findOneAndUpdate(
          {
            flightId: flight._id,
            cabinClass: dto.cabinClass,
            $expr: { $lte: [{ $add: ['$bookedSeats', '$heldSeats', q.seated] }, '$seatCount'] },
          },
          { $inc: { heldSeats: q.seated } },
          { session, returnDocument: 'after' },
        );
        if (!cabin)
          throw new ApiException(HttpStatus.CONFLICT, ErrorCode.SEATS_UNAVAILABLE,
            `Not enough seats left in ${dto.cabinClass} on flight ${s.flight.flightNumber}`);
        reserved.push({ flight, cabin });
      }

      // (3) Prices are re-read from the reserved cabins, so the snapshot is what was really held.
      const out = reserved[0];
      const ret = reserved[1];
      const pricing = priceTrip(q.people, out.cabin.price, ret?.cabin.price ?? 0);
      // FLT-28: numbered seats on the outbound flight, only for passengers who take a seat
      const bookingId = new Types.ObjectId();
      const seatOf = await this.seats.assign(session, {
        flightId: out.flight._id,
        cabinClass: dto.cabinClass,
        ownerId: bookingId,
        requests: q.people.filter((p) => p.type !== 'infant'),
      });
      const [created] = await this.bookings.create(
        [{
          _id: bookingId,
          userId, flightId: out.flight._id, airlineId: out.flight.airlineId, cabinClass: dto.cabinClass,
          seatCount: q.seated,
          passengers: pricing.passengers.map((p) =>
            Object.assign({}, p, { seatNumber: seatOf.get(p.passportNumber) })),
          flightNumber: out.flight.flightNumber, departureAirport: out.flight.departureAirport,
          arrivalAirport: out.flight.arrivalAirport, departureTime: out.flight.departureTime,
          arrivalTime: out.flight.arrivalTime,
          ...(ret
            ? {
                returnSegment: {
                  flightId: ret.flight._id, airlineId: ret.flight.airlineId, cabinClass: dto.cabinClass,
                  flightNumber: ret.flight.flightNumber, departureAirport: ret.flight.departureAirport,
                  arrivalAirport: ret.flight.arrivalAirport, departureTime: ret.flight.departureTime,
                  arrivalTime: ret.flight.arrivalTime, pricePerSeat: ret.cabin.price,
                },
              }
            : {}),
          tripEndsAt: ret ? ret.flight.departureTime : out.flight.departureTime,
          pricePerSeat: out.cabin.price, baggageTotal: pricing.baggageTotal, totalAmount: pricing.totalAmount,
          currency: PLATFORM_CURRENCY, status: BookingStatus.PENDING_PAYMENT,
          holdExpiresAt: new Date(Date.now() + HOLD_MINUTES * 60_000),
        }],
        { session },
      );
      return created;
    });

    const trip = await this.describeTrip({
      segments: [
        {
          flightNumber: booking.flightNumber, from: booking.departureAirport, to: booking.arrivalAirport,
          departureTime: booking.departureTime, arrivalTime: booking.arrivalTime,
          cabinClass: booking.cabinClass, pricePerSeat: booking.pricePerSeat,
        },
        ...(booking.returnSegment
          ? [{
              flightNumber: booking.returnSegment.flightNumber, from: booking.returnSegment.departureAirport,
              to: booking.returnSegment.arrivalAirport, departureTime: booking.returnSegment.departureTime,
              arrivalTime: booking.returnSegment.arrivalTime, cabinClass: booking.returnSegment.cabinClass,
              pricePerSeat: booking.returnSegment.pricePerSeat,
            }]
          : []),
      ],
      passengers: booking.passengers.map((p) => {
        // FLT-28: the summary shows the seats the user CHOSE (as before round trips); auto-assigned
        // seats appear on the booking itself.
        const chosen = q.people.find((x) => x.passportNumber === p.passportNumber)?.seatNumber;
        return {
          fullName: p.fullName, dateOfBirth: p.dateOfBirth, passportNumber: p.passportNumber,
          type: p.type ?? 'adult', extraBags: p.extraBags, baggageFee: p.baggageFee, fare: p.fare ?? 0,
          ...(chosen ? { seatNumber: chosen } : {}),
        };
      }),
      seatCount: booking.seatCount, baggageTotal: booking.baggageTotal, totalAmount: booking.totalAmount,
    });
    return Object.assign({ bookingId: String(booking._id), status: booking.status, holdExpiresAt: booking.holdExpiresAt }, trip);
  }

  // --------------------------- called by Youssef (token FLIGHT_BOOKING_LIFECYCLE)

  /** Pending Payment -> Confirmed after the webhook verified payment (FLT-23). Idempotent. */
  async confirmBooking({ bookingId, paymentId }: ConfirmBookingInput): Promise<void> {
    const existing = await this.bookings.findById(bookingId).lean();
    if (!existing) {
      if (await this.changes.isChange(bookingId))
        return this.changes.confirmChange({ bookingId, paymentId });
      throw new NotFoundException('Flight booking not found');
    }
    if (existing.status === BookingStatus.CONFIRMED && existing.paymentId === paymentId) return; // webhook retry

    let confirmed: FlightBookingDocument | null = null;
    for (let attempt = 0; attempt < 5 && !confirmed; attempt++) {
      try {
        confirmed = await this.inTransaction(async (session) => {
          const b = await this.bookings.findOneAndUpdate(
            { _id: bookingId, status: BookingStatus.PENDING_PAYMENT, holdExpiresAt: { $gt: new Date() } },
            {
              status: BookingStatus.CONFIRMED, reference: generateBookingReference(),
              paymentId, confirmedAt: new Date(), holdExpiresAt: null,
            },
            { session, returnDocument: 'after' },
          );
          if (!b) return null;
          // held seats -> booked seats, on every flight of the trip (one transaction)
          for (const k of segmentKeys(b))
            await this.cabins.updateOne(
              { flightId: k.flightId, cabinClass: k.cabinClass },
              { $inc: { heldSeats: -b.seatCount, bookedSeats: b.seatCount } },
              { session },
            );
          return b;
        });
        if (!confirmed) break;
      } catch (e) {
        if ((e as { code?: number }).code !== 11000) throw e; // reference collision: retry
      }
    }
    if (!confirmed)
      throw new ApiException(HttpStatus.CONFLICT, ErrorCode.HOLD_EXPIRED,
        'Booking cannot be confirmed (hold expired or wrong status)');

    await this.safeNotify(() =>
      this.notifications.notify({
        userId: String(confirmed!.userId), type: 'booking_confirmed', title: 'Flight booking confirmed',
        message: `Your booking ${confirmed!.reference} is confirmed. You can download your e-ticket.`,
        data: { bookingType: 'flight', bookingId },
      }));
  }

  /** Gives seats back. Idempotent. Pending -> Expired; Confirmed + 'cancelled' -> Cancelled. */
  async releaseInventory({ bookingId, reason }: ReleaseInventoryInput): Promise<void> {
    const b = await this.bookings.findById(bookingId).lean();
    if (!b) {
      if (await this.changes.isChange(bookingId))
        return this.changes.releaseInventory({ bookingId, reason });
      throw new NotFoundException('Flight booking not found');
    }
    if (b.status === BookingStatus.PENDING_PAYMENT) {
      await this.inTransaction(async (session) => {
        const expired = await this.bookings.findOneAndUpdate(
          { _id: bookingId, status: BookingStatus.PENDING_PAYMENT },
          { status: BookingStatus.EXPIRED, holdExpiresAt: null },
          { session, returnDocument: 'after' },
        );
        if (!expired) return; // someone else already released/confirmed it
        for (const k of segmentKeys(expired))
          await this.cabins.updateOne(
            { flightId: k.flightId, cabinClass: k.cabinClass },
            { $inc: { heldSeats: -expired.seatCount } },
            { session },
          );
        await this.seats.release(session, expired._id); // FLT-28
      });
    } else if (b.status === BookingStatus.CONFIRMED && reason === 'cancelled') {
      await this.cancelConfirmed({ _id: bookingId }, 'system');
    }
  }

  /** ACC-12 (token FLIGHT_UPCOMING_BOOKINGS_CHECKER): the trip is not over until its LAST flight has departed. */
  async hasUpcomingConfirmedBookings(userId: string): Promise<boolean> {
    return !!(await this.bookings.exists({
      userId, status: BookingStatus.CONFIRMED, tripEndsAt: { $gt: new Date() },
    }));
  }

  /** PAY-01/02/03 (token FLIGHT_BOOKING_PAYMENT_READER). Refunds use the OUTBOUND flight (FLT-12). */
  async getPaymentSnapshot(bookingId: string): Promise<BookingPaymentSnapshot | null> {
    const b = await this.bookings.findById(bookingId).lean();
    if (!b) {
      // FLT-27 (bonus): a flight change that is being paid for
      const c = await this.changes.findById(bookingId);
      if (!c) return null;
      return {
        bookingId: String(c._id),
        userId: String(c.userId),
        status: CHANGE_AS_BOOKING_STATUS[c.status],
        totalAmount: c.amountDue,
        currency: c.currency,
        holdExpiresAt: c.holdExpiresAt,
        startsAt: c.toDepartureTime,
        policies: await this.policiesFor(c.airlineId, c.toFlightId, c.cabinClass),
        parentBookingId: String(c.bookingId),
      };
    }
    const keys = segmentKeys(b);
    const airlineIds = [b.airlineId, ...(b.returnSegment ? [b.returnSegment.airlineId] : [])];
    const [policies, cabins] = await Promise.all([
      Promise.all(airlineIds.map((id) => this.policies.findOne({ airlineId: id }).lean())),
      Promise.all(keys.map((k) => this.cabins.findOne({ flightId: k.flightId, cabinClass: k.cabinClass }).lean())),
    ]);
    const bags = baggageRules(policies);
    const found = cabins.flatMap((c) => (c ? [c] : []));
    return {
      bookingId: String(b._id), userId: String(b.userId), status: b.status,
      totalAmount: b.totalAmount, currency: b.currency, holdExpiresAt: b.holdExpiresAt,
      startsAt: b.departureTime,
      policies: {
        cancellationTiers: (policies[0]?.cancellationTiers ?? []).map((t) => ({
          daysBefore: t.daysBefore, refundPercentage: t.refundPercentage,
        })),
        baggagePolicy: found.length
          ? {
              freeBags: Math.min(...found.map((c) => c.freeBaggage)),
              maxWeightKgPerBag: Math.min(...found.map((c) => c.maxBagWeightKg)),
              extraBagPrice: bags.price, maxExtraBags: bags.max,
            }
          : null,
        checkInTime: null, checkOutTime: null,
      },
    };
  }

  /** PAY-02 policies of an airline for one booked cabin (FLT-04, FLT-08, FLT-09). */
  private async policiesFor(airlineId: Types.ObjectId, flightId: Types.ObjectId, cabinClass: CabinClass) {
    const policy = await this.policies.findOne({ airlineId }).lean();
    const cabin = await this.cabins.findOne({ flightId, cabinClass }).lean();
    return {
      cancellationTiers: (policy?.cancellationTiers ?? []).map((t) => ({
        daysBefore: t.daysBefore,
        refundPercentage: t.refundPercentage,
      })),
      baggagePolicy: cabin
        ? {
            freeBags: cabin.freeBaggage,
            maxWeightKgPerBag: cabin.maxBagWeightKg,
            extraBagPrice: policy?.extraBagPrice ?? 0,
            maxExtraBags: policy?.maxExtraBags ?? 0,
          }
        : null,
      checkInTime: null,
      checkOutTime: null,
    };
  }

  /** Yassin's FLIGHT_BOOKING_HISTORY_READER: true if the flight EVER had a booking (any status, either leg of a round trip). */
  async hasAnyBooking(flightId: string, session: ClientSession): Promise<boolean | null> {
    return !!(await this.bookings.exists(usesFlight(flightId)).session(session));
  }

  // ------------------------------------------------------------ FLT-25: reading

  async list(userId: string, q: ListMyBookingsQueryDto) {
    const now = new Date();
    const filter: QueryFilter<FlightBooking> = { userId };
    let sort: Record<string, 1 | -1> = { departureTime: -1 };
    if (q.group === 'upcoming') {
      filter.status = BookingStatus.CONFIRMED; filter.tripEndsAt = { $gt: now }; sort = { departureTime: 1 };
    } else if (q.group === 'past') {
      filter.$or = [
        { status: BookingStatus.COMPLETED },
        { status: BookingStatus.CONFIRMED, tripEndsAt: { $lte: now } },
      ];
    } else if (q.group === 'cancelled') filter.status = BookingStatus.CANCELLED;
    else filter.status = { $ne: BookingStatus.EXPIRED };
    const page = await paginate(this.bookings, filter, { page: q.page, sort });
    return { ...page, items: await this.withZones(page.items) };
  }

  async getOne(user: AuthenticatedUser, id: string) {
    const b = await this.bookings.findById(id).lean();
    if (!b || (String(b.userId) !== user.id && user.role !== UserRole.ADMIN))
      throw new NotFoundException('Flight booking not found'); // do not reveal other users' bookings
    const [withZones] = await this.withZones([b]);
    return withZones;
  }

  /**
   * PATCH /flight-bookings/:id/seats (FLT-28, bonus, Youssef Khafagy): move passengers of my Pending Payment
   * or Confirmed booking to other free seats of the OUTBOUND flight before it departs.
   */
  async changeSeats(userId: string, id: string, dto: ChangeSeatsDto) {
    return this.inTransaction(async (session) => {
      const b = await this.bookings.findOneAndUpdate(
        {
          _id: id,
          userId,
          status: { $in: [BookingStatus.PENDING_PAYMENT, BookingStatus.CONFIRMED] },
          departureTime: { $gt: new Date() },
        },
        { $set: { updatedAt: new Date() } },
        { session, returnDocument: 'after' },
      );
      if (!b) {
        const exists = await this.bookings.exists({ _id: id, userId }).session(session);
        if (!exists) throw new NotFoundException('Flight booking not found');
        throw new ApiException(
          HttpStatus.CONFLICT,
          ErrorCode.BOOKING_NOT_CANCELLABLE,
          'Seats can only be changed on a Pending Payment or Confirmed booking before departure',
        );
      }
      const passports = new Set(b.passengers.map((p) => p.passportNumber));
      for (const s of dto.seats)
        if (!passports.has(s.passportNumber))
          throw new ApiException(
            HttpStatus.BAD_REQUEST,
            ErrorCode.INVALID_PASSENGERS,
            `No passenger with passport/ID ${s.passportNumber} on this booking`,
          );
      const seatOf = await this.seats.reassign(session, {
        flightId: b.flightId,
        cabinClass: b.cabinClass,
        ownerId: b._id,
        requests: dto.seats,
      });
      b.passengers.forEach((p) => {
        const seat = seatOf.get(p.passportNumber);
        if (seat) p.seatNumber = seat;
      });
      await b.save({ session });
      return {
        bookingId: String(b._id),
        passengers: b.passengers.map((p) => ({
          fullName: p.fullName,
          passportNumber: p.passportNumber,
          seatNumber: p.seatNumber ?? null,
        })),
      };
    });
  }

  // ----------------------------------------------------------- FLT-23: e-ticket

  async eTicket(userId: string, id: string) {
    const b = await this.bookings.findOne({ _id: id, userId }).lean();
    if (!b) throw new NotFoundException('Flight booking not found');
    if (b.status !== BookingStatus.CONFIRMED && b.status !== BookingStatus.COMPLETED)
      throw new ApiException(HttpStatus.BAD_REQUEST, ErrorCode.BAD_REQUEST, 'E-ticket is only available for confirmed bookings');

    const legs = [
      {
        title: b.returnSegment ? 'Outbound flight' : 'Flight', airlineId: b.airlineId, flightNumber: b.flightNumber,
        from: b.departureAirport, to: b.arrivalAirport, departs: b.departureTime, arrives: b.arrivalTime,
        cabin: b.cabinClass,
      },
      ...(b.returnSegment
        ? [{
            title: 'Return flight', airlineId: b.returnSegment.airlineId, flightNumber: b.returnSegment.flightNumber,
            from: b.returnSegment.departureAirport, to: b.returnSegment.arrivalAirport,
            departs: b.returnSegment.departureTime, arrives: b.returnSegment.arrivalTime,
            cabin: b.returnSegment.cabinClass,
          }]
        : []),
    ];
    const [zones, airlines] = await Promise.all([
      this.timeZones([...new Set(legs.flatMap((l) => [l.from, l.to]))]),
      this.airlines.find({ _id: { $in: legs.map((l) => l.airlineId) } }).lean(),
    ]);
    const airlineName = new Map(airlines.map((a) => [String(a._id), a.name]));
    const local = (d: Date, code: string) => {
      const zone = zones.get(code);
      return zone ? formatLocal(d, zone) : d.toISOString();
    };

    const pdf = await new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A4', margin: 50 });
      const chunks: Buffer[] = [];
      doc.on('data', (c: Buffer) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);
      doc.fontSize(22).text('E-TICKET', { align: 'center' }).moveDown(0.5);
      doc.fontSize(14).text(`Booking reference: ${b.reference}`, { align: 'center' }).moveDown();
      for (const l of legs) {
        doc.fontSize(13).text(l.title).fontSize(12)
          .text(`Airline: ${airlineName.get(String(l.airlineId)) ?? ''}   Flight: ${l.flightNumber}   Cabin: ${l.cabin}`)
          .text(`From: ${l.from}   Departs: ${local(l.departs, l.from)}`)
          .text(`To: ${l.to}   Arrives: ${local(l.arrives, l.to)}`)
          .moveDown();
      }
      doc.fontSize(13).text('Passengers').fontSize(12);
      b.passengers.forEach((p, i) =>
        doc.text(`${i + 1}. ${p.fullName} (${p.type ?? 'adult'})  |  ID/Passport: ${p.passportNumber}  |  Seat: ${p.seatNumber ?? '-'}  |  Extra bags: ${p.extraBags}`));
      doc.moveDown().text(`Total paid: ${b.totalAmount.toFixed(2)} ${b.currency}`);
      doc.end();
    });
    return { pdf, filename: `e-ticket-${b.reference}.pdf` };
  }

  // -------------------------------------------------------- FLT-26: cancelling

  /** Cancelling is always for the whole booking, and only before the OUTBOUND flight departs (FLT-12(a), FLT-26). */
  private async ownedConfirmed(userId: string, id: string) {
    const b = await this.bookings.findOne({ _id: id, userId }).lean();
    if (!b) throw new NotFoundException('Flight booking not found');
    if (b.status !== BookingStatus.CONFIRMED)
      throw new ApiException(HttpStatus.BAD_REQUEST, ErrorCode.BOOKING_NOT_CANCELLABLE, `A ${b.status} booking cannot be cancelled`);
    if (b.departureTime <= new Date())
      throw new ApiException(HttpStatus.BAD_REQUEST, ErrorCode.BOOKING_NOT_CANCELLABLE, 'Cancellation after departure is not allowed');
    return b;
  }

  /** The user sees the refund BEFORE confirming (computed by Youssef's service from the outbound flight's tiers). */
  async refundPreview(userId: string, id: string): Promise<RefundPreview> {
    await this.ownedConfirmed(userId, id);
    return this.refundPreviews.previewRefund({ bookingType: 'flight', bookingId: id, reason: 'user_cancellation' });
  }

  async cancel(userId: string, id: string) {
    await this.ownedConfirmed(userId, id);
    const cancelled = await this.cancelConfirmed(
      { _id: id, userId, departureTime: { $gt: new Date() } }, 'user');
    if (!cancelled)
      throw new ApiException(HttpStatus.CONFLICT, ErrorCode.BOOKING_NOT_CANCELLABLE, 'This booking can no longer be cancelled');
    const refund = await this.issueRefund(cancelled, 'user_cancellation', false, userId);
    await this.safeNotify(() =>
      this.notifications.notify({
        userId, type: 'booking_cancelled', title: 'Flight booking cancelled',
        message: `Your booking ${cancelled.reference} was cancelled.`,
        data: { bookingType: 'flight', bookingId: id },
      }));
    return { bookingId: id, status: BookingStatus.CANCELLED, refund };
  }

  /** Atomic Confirmed -> Cancelled + seats back to inventory on every flight of the trip. Returns null if it was not Confirmed. */
  private async cancelConfirmed(filter: QueryFilter<FlightBooking>, by: 'user' | 'provider' | 'system') {
    const cancelled = await this.inTransaction(async (session) => {
      const b = await this.bookings.findOneAndUpdate(
        { ...filter, status: BookingStatus.CONFIRMED },
        { status: BookingStatus.CANCELLED, cancelledAt: new Date(), cancelledBy: by },
        { session, returnDocument: 'after' },
      );
      if (!b) return null;
      for (const k of segmentKeys(b))
        await this.cabins.updateOne(
          { flightId: k.flightId, cabinClass: k.cabinClass },
          { $inc: { bookedSeats: -b.seatCount } },
          { session },
        );
      await this.seats.release(session, b._id); // FLT-28
      return b;
    });
    if (cancelled) await this.changes.discardOpenFor(cancelled._id); // FLT-27
    return cancelled;
  }

  private async issueRefund(b: FlightBookingDocument, reason: 'user_cancellation' | 'flight_cancelled', fullRefund: boolean, requestedBy?: string) {
    try {
      const r = await this.refunds.createRefund({
        bookingType: 'flight', bookingId: String(b._id), reason, fullRefund, requestedBy,
      });
      await this.bookings.updateOne({ _id: b._id }, { refundId: r.refundId, refundAmount: r.amount, refundStatus: r.status });
      return r;
    } catch (e) {
      this.logger.error(`Refund failed for flight booking ${String(b._id)}: ${(e as Error).message}`);
      await this.bookings.updateOne({ _id: b._id }, { refundStatus: 'failed' });
      return null;
    }
  }

  private async safeNotify(fn: () => Promise<void>) {
    try { await fn(); } catch (e) { this.logger.error(`Notification failed: ${(e as Error).message}`); }
  }

  // ------------------------------ events from Yassin (flight.cancelled / updated)

  /**
   * FLT-06: confirmed bookings -> Cancelled with a 100% refund; holds released. Safe to run twice.
   * A round trip is cancelled as a whole when either of its flights is cancelled (FLT-12(a)).
   */
  async handleFlightCancelled(p: FlightEventPayload): Promise<void> {
    await this.changes.releaseForFlight(p.flightId);
    const pending = await this.bookings
      .find({ ...usesFlight(p.flightId), status: BookingStatus.PENDING_PAYMENT }).select('_id').lean();
    for (const x of pending) await this.releaseInventory({ bookingId: String(x._id), reason: 'cancelled' });

    const confirmed = await this.bookings
      .find({ ...usesFlight(p.flightId), status: BookingStatus.CONFIRMED }).select('_id').lean();
    let failures = 0;
    for (const x of confirmed) {
      try {
        const b = await this.cancelConfirmed({ _id: x._id }, 'provider');
        if (!b) continue;
        await this.issueRefund(b, 'flight_cancelled', true);
        await this.safeNotify(() =>
          this.notifications.notify({
            userId: String(b.userId), type: 'booking_cancelled', title: 'Your flight was cancelled',
            message: `The airline cancelled a flight of your booking ${b.reference}. The whole booking is cancelled and you will get a full refund.`,
            data: { bookingType: 'flight', bookingId: String(b._id) },
          }));
      } catch (e) {
        failures++;
        this.logger.error(`Could not cancel booking ${String(x._id)}: ${(e as Error).message}`);
      }
    }
    if (failures) throw new Error(`${failures} booking(s) failed; Yassin's outbox will retry`);
  }

  /** FLT-05: refresh stored times (outbound or return flight) and notify passengers with Confirmed bookings. */
  async handleFlightUpdated(p: FlightEventPayload): Promise<void> {
    const flight = await this.flights.findById(p.flightId).lean();
    if (!flight) return;
    const affected = await this.bookings.find({
      ...usesFlight(flight._id),
      status: { $in: [BookingStatus.PENDING_PAYMENT, BookingStatus.CONFIRMED] },
    });
    for (const b of affected) {
      if (String(b.flightId) === String(flight._id)) {
        b.departureTime = flight.departureTime;
        b.arrivalTime = flight.arrivalTime;
      }
      if (b.returnSegment && String(b.returnSegment.flightId) === String(flight._id)) {
        b.returnSegment.departureTime = flight.departureTime;
        b.returnSegment.arrivalTime = flight.arrivalTime;
      }
      b.tripEndsAt = b.returnSegment ? b.returnSegment.departureTime : b.departureTime;
      await b.save();
    }
    const userIds = [...new Set(affected.filter((b) => b.status === BookingStatus.CONFIRMED).map((b) => String(b.userId)))];
    if (userIds.length)
      await this.notifications.notifyMany(userIds, {
        type: 'flight_schedule_changed', title: 'Flight schedule changed',
        message: `The schedule of flight ${flight.flightNumber} has changed. Please check the new times.`,
        data: { flightId: String(flight._id) },
      });
  }

  // ------------------------------------------------------------ background jobs

  /** FLT-22: unpaid holds expire after 10 minutes and the seats are released. */
  async expireOverdueHolds(): Promise<number> {
    const overdue = await this.bookings
      .find({ status: BookingStatus.PENDING_PAYMENT, holdExpiresAt: { $lte: new Date() } })
      .select('_id').limit(500).lean();
    for (const o of overdue) await this.releaseInventory({ bookingId: String(o._id), reason: 'hold_expired' });
    return overdue.length;
  }

  /** GEN-11: Confirmed -> Completed once the LAST flight of the trip has departed. */
  async completeDeparted(): Promise<void> {
    await this.bookings.updateMany(
      { status: BookingStatus.CONFIRMED, tripEndsAt: { $lte: new Date() } },
      { status: BookingStatus.COMPLETED },
    );
  }

  // ------------------------------------------- FLT-29: airline moderator views

  async bookingsForFlight(user: AuthenticatedUser, flightId: string, q: FlightBookingsQueryDto) {
    const flight = await this.flights.findById(flightId).lean();
    if (!flight) throw new NotFoundException('Flight not found');
    await this.moderators.assertCanManage(user, ProviderType.AIRLINE, String(flight.airlineId));
    const filter: QueryFilter<FlightBooking> = {
      ...usesFlight(flight._id),
      status: q.status ?? { $in: [BookingStatus.CONFIRMED, BookingStatus.CANCELLED] },
    };
    const [page, cabins] = await Promise.all([
      paginate(this.bookings, filter, {
        page: q.page, sort: { createdAt: -1 },
        projection: { reference: 1, passengers: 1, cabinClass: 1, seatCount: 1, status: 1 },
      }),
      this.cabins.find({ flightId: flight._id }).lean(),
    ]);
    return {
      ...page,
      seatsRemaining: cabins.map((c) => ({ cabinClass: c.cabinClass, remaining: c.seatCount - c.bookedSeats - c.heldSeats })),
    };
  }

  async passengersCsv(user: AuthenticatedUser, flightId: string): Promise<string> {
    const flight = await this.flights.findById(flightId).lean();
    if (!flight) throw new NotFoundException('Flight not found');
    await this.moderators.assertCanManage(user, ProviderType.AIRLINE, String(flight.airlineId));
    const rows = await this.bookings
      .find({ ...usesFlight(flight._id), status: BookingStatus.CONFIRMED }).sort({ createdAt: 1 }).lean();
    const out: CsvValue[][] = [['Reference', 'Passenger', 'Type', 'Passport/ID', 'Date of birth', 'Cabin', 'Seat', 'Extra bags', 'Status']];
    for (const b of rows)
      for (const p of b.passengers)
        out.push([b.reference, p.fullName, p.type ?? '', p.passportNumber, p.dateOfBirth.toISOString().slice(0, 10), b.cabinClass, p.seatNumber ?? '', p.extraBags, b.status]);
    return toCsv(out);
  }
}
