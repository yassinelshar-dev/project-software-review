import type { PaginationMeta } from "@/lib/api/types";

/** Response types of the backend flight-bookings module (Swagger: "Flight bookings"). */
export type BookingStatus = "Pending Payment" | "Confirmed" | "Completed" | "Expired" | "Cancelled";
export type BookingGroup = "upcoming" | "past" | "cancelled";
/** FLT-12(b): set by the server from the date of birth on the outbound departure date. */
export type PassengerType = "adult" | "child" | "infant";
export type TripType = "one-way" | "round-trip";

export interface BookingPassenger {
  fullName: string;
  dateOfBirth: string;
  passportNumber: string;
  extraBags: number;
  baggageFee: number;
  /** Missing on bookings made before passenger types existed. */
  type?: PassengerType;
  /** Fare of the whole trip for this passenger, without baggage (infants pay 10%). */
  fare?: number;
}

export interface SummarySegment {
  flightNumber: string;
  from: string;
  to: string;
  departureLocal: string;
  arrivalLocal: string;
  cabinClass: string;
  pricePerSeat: number;
}

/** POST /flight-bookings (summary, reserves nothing) */
export interface BookingSummary {
  tripType: TripType;
  segments: SummarySegment[];
  /** Seats taken on each flight: adults + children (infants take no seat). */
  seatCount: number;
  passengers: BookingPassenger[];
  baggageTotal: number;
  totalAmount: number;
  currency: string;
}

/** POST /flight-bookings/hold */
export interface HoldResult extends BookingSummary {
  bookingId: string;
  status: BookingStatus;
  holdExpiresAt: string;
}

/** The return flight of a round trip (the outbound flight is in the booking's own fields). */
export interface BookingSegment {
  flightId: string;
  flightNumber: string;
  departureAirport: string;
  arrivalAirport: string;
  departureTime: string;
  arrivalTime: string;
  departureTimeZone: string | null;
  arrivalTimeZone: string | null;
  cabinClass: string;
  pricePerSeat: number;
}

/** GET /flight-bookings (items) and GET /flight-bookings/:id */
export interface FlightBookingItem {
  _id: string;
  flightId: string;
  cabinClass: string;
  seatCount: number;
  passengers: BookingPassenger[];
  flightNumber: string;
  departureAirport: string;
  arrivalAirport: string;
  departureTime: string;
  arrivalTime: string;
  departureTimeZone: string | null;
  arrivalTimeZone: string | null;
  returnSegment?: BookingSegment;
  pricePerSeat: number;
  baggageTotal: number;
  totalAmount: number;
  currency: string;
  status: BookingStatus;
  holdExpiresAt: string | null;
  reference?: string;
  confirmedAt?: string;
  cancelledAt?: string;
  cancelledBy?: "user" | "provider" | "system";
  refundId?: string | null;
  refundAmount?: number;
  refundStatus?: string;
}

/** GET /flight-bookings/:id/refund-preview (Youssef's RefundPreview) */
export interface RefundPreview {
  amount: number;
  currency: string;
  refundPercentage: number;
  daysBeforeStart: number | null;
  appliedTierDaysBefore: number | null;
}

/** GET /flights/:id/bookings (airline moderator, FLT-29) */
export interface ModeratorBookingRow {
  _id: string;
  reference?: string;
  passengers: { fullName: string }[];
  cabinClass: string;
  seatCount: number;
  status: BookingStatus;
}
export interface ModeratorBookings {
  items: ModeratorBookingRow[];
  meta: PaginationMeta;
  seatsRemaining: { cabinClass: string; remaining: number }[];
}
