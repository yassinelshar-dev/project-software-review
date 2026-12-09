import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongoSchema, Types, type HydratedDocument } from 'mongoose';
import { BookingStatus, CabinClass } from '../flight-bookings.imports.js';
import { PASSENGER_TYPES, type PassengerType } from '../trip-rules.js';

@Schema({ _id: false })
export class Passenger {
  @Prop({ required: true, trim: true }) fullName: string;
  @Prop({ required: true }) dateOfBirth: Date;
  @Prop({ required: true, trim: true, uppercase: true }) passportNumber: string;
  @Prop({ default: 0, min: 0 }) extraBags: number;
  @Prop({ default: 0, min: 0 }) baggageFee: number;
  /** FLT-12(b): derived from the date of birth on the outbound departure date (older bookings have none). */
  @Prop({ type: String, enum: PASSENGER_TYPES }) type?: PassengerType;
  /** Cabin fare of the whole trip for this passenger (infants 10%), without baggage. */
  @Prop({ type: Number, min: 0 }) fare?: number;
  /** FLT-28 (bonus): seat on the booked flight, e.g. "12C". */
  @Prop({ type: String }) seatNumber?: string;
}
export const PassengerSchema = SchemaFactory.createForClass(Passenger);

/** The return flight of a round trip (FLT-12(a)); the outbound flight stays in the booking's own fields. */
@Schema({ _id: false })
export class FlightSegment {
  @Prop({ type: MongoSchema.Types.ObjectId, ref: 'Flight', required: true })
  flightId: Types.ObjectId;
  @Prop({ type: MongoSchema.Types.ObjectId, ref: 'Airline', required: true })
  airlineId: Types.ObjectId;
  @Prop({ type: String, enum: Object.values(CabinClass), required: true })
  cabinClass: CabinClass;
  @Prop({ required: true }) flightNumber: string;
  @Prop({ required: true }) departureAirport: string;
  @Prop({ required: true }) arrivalAirport: string;
  @Prop({ required: true }) departureTime: Date;
  @Prop({ required: true }) arrivalTime: Date;
  @Prop({ required: true }) pricePerSeat: number;
}
export const FlightSegmentSchema = SchemaFactory.createForClass(FlightSegment);

@Schema({ collection: 'flightbookings', timestamps: true })
export class FlightBooking {
  @Prop({
    type: MongoSchema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  })
  userId: Types.ObjectId;
  @Prop({
    type: MongoSchema.Types.ObjectId,
    ref: 'Flight',
    required: true,
    index: true,
  })
  flightId: Types.ObjectId;
  @Prop({ type: MongoSchema.Types.ObjectId, ref: 'Airline', required: true })
  airlineId: Types.ObjectId;
  @Prop({ type: String, enum: Object.values(CabinClass), required: true })
  cabinClass: CabinClass;

  @Prop({ required: true, min: 1 }) seatCount: number;
  @Prop({ type: [PassengerSchema], default: [] }) passengers: Passenger[];

  // Snapshots, so lists need no joins and later changes don't alter the booking.
  @Prop({ required: true }) flightNumber: string;
  @Prop({ required: true }) departureAirport: string;
  @Prop({ required: true }) arrivalAirport: string;
  @Prop({ required: true }) departureTime: Date; // UTC, refreshed by flight.updated
  @Prop({ required: true }) arrivalTime: Date;

  /** FLT-12(a): present only for round trips: one booking, one payment, one reference. */
  @Prop({ type: FlightSegmentSchema }) returnSegment?: FlightSegment;
  /** Departure of the LAST flight: when the trip is over (Upcoming/Past, Completed, ACC-12). */
  @Prop({ type: Date, index: true }) tripEndsAt?: Date;

  @Prop({ required: true }) pricePerSeat: number;
  @Prop({ default: 0 }) baggageTotal: number;
  @Prop({ required: true }) totalAmount: number;
  @Prop({ required: true }) currency: string;

  // GEN-11 lifecycle
  @Prop({
    type: String,
    enum: Object.values(BookingStatus),
    default: BookingStatus.PENDING_PAYMENT,
    required: true,
  })
  status: BookingStatus;
  @Prop({ type: Date, default: null }) holdExpiresAt: Date | null;

  @Prop({ type: String, unique: true, sparse: true }) reference?: string; // FLT-23
  @Prop({ type: String }) paymentId?: string;
  @Prop({ type: Date }) confirmedAt?: Date;

  @Prop({ type: Date }) cancelledAt?: Date;
  @Prop({ type: String, enum: ['user', 'provider', 'system'] })
  cancelledBy?: 'user' | 'provider' | 'system';
  @Prop({ type: String }) refundId?: string;
  @Prop({ type: Number }) refundAmount?: number;
  @Prop({ type: String }) refundStatus?: string;
}
export type FlightBookingDocument = HydratedDocument<FlightBooking>;
export const FlightBookingSchema = SchemaFactory.createForClass(FlightBooking);
FlightBookingSchema.index({ userId: 1, status: 1, tripEndsAt: 1 });
FlightBookingSchema.index({ 'returnSegment.flightId': 1, status: 1 });
FlightBookingSchema.index({ flightId: 1, status: 1 });
FlightBookingSchema.index({ status: 1, holdExpiresAt: 1 });
