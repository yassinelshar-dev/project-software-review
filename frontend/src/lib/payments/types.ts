/**
 * Payments and refunds (PAY-01..PAY-04), mirroring the backend DTOs in
 * backend/src/payments/dto and backend/src/refunds/dto. Owner: Youssef Khafagy.
 */

export type BookingType = "flight" | "hotel";

/** One cancellation tier (FLT-09 / HTL-10): this % back when cancelling at least daysBefore days ahead. */
export interface CancellationTier {
  daysBefore: number;
  refundPercentage: number;
}

/** Flights only (FLT-04, FLT-08). */
export interface BaggagePolicy {
  freeBags: number;
  maxWeightKgPerBag: number;
  extraBagPrice: number;
  maxExtraBags: number;
}

/** GET /api/bookings/:type/:id/policies (PAY-02). */
export interface BookingPolicies {
  bookingType: BookingType;
  bookingId: string;
  cancellationTiers: CancellationTier[];
  baggagePolicy: BaggagePolicy | null;
  /** Hotels only, "HH:mm". */
  checkInTime: string | null;
  checkOutTime: string | null;
  accepted: boolean;
  acceptedAt: string | null;
}

export type PaymentStatus = "pending" | "failed" | "succeeded" | "cancelled";

/** POST /api/payments, GET /api/payments/:id. */
export interface Payment {
  id: string;
  bookingType: BookingType;
  bookingId: string;
  status: PaymentStatus;
  /** Major units, e.g. 2500.5 (EGP, PAY-04). */
  amount: number;
  amountMinor: number;
  currency: string;
  stripePaymentIntentId: string;
  /** Pay before this time (10-minute hold). */
  holdExpiresAt: string;
  succeededAt: string | null;
  createdAt: string;
  /** Only on POST /api/payments; used by Stripe Elements, never stored. */
  clientSecret?: string;
}

/** GET /api/refunds/:id (PAY-03). */
export interface Refund {
  id: string;
  bookingType: BookingType;
  bookingId: string;
  reason: string;
  status: "pending" | "succeeded" | "failed";
  statusLabel: "Pending" | "Refunded" | "Failed";
  refundPercentage: number;
  daysBeforeStart: number | null;
  appliedTierDaysBefore: number | null;
  amount: number;
  currency: string;
  createdAt: string;
}
