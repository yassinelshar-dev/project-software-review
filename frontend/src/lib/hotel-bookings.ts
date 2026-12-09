/**
 * Hotel reservations (Mohamed Hashad: HTL-16..HTL-24). Types mirror the backend's
 * hotel-bookings, hotels, refunds and reviews responses.
 */

export type HotelBookingStatus = "Pending Payment" | "Confirmed" | "Completed" | "Expired" | "Cancelled";

export interface CancellationTier {
  daysBefore: number;
  refundPercentage: number;
}

export interface HotelPolicy {
  checkInTime: string | null;
  checkOutTime: string | null;
  cancellationTiers: CancellationTier[];
}

/** GET /api/hotels/:id/rooms/available and `availableRooms` on GET /api/hotels/:id (HTL-15). */
export interface FreeRoom {
  roomId: string;
  roomNumber: string;
  type: string;
  beds: number;
  maxOccupancy: number;
  pricePerNight: number;
  nights: number;
  totalPrice: number;
}

/** GET /api/hotels/:id with checkInDate/checkOutDate (HTL-02). */
export interface HotelDetails {
  _id: string;
  name: string;
  address: string;
  starClass: number;
  currency: string;
  status: string;
  photos: string[];
  policy: HotelPolicy | null;
  availableRooms?: FreeRoom[];
}

export interface BookedRoom {
  roomId: string;
  roomNumber: string;
  type: string;
  pricePerNight: number;
  adults: number;
  childrenAges: number[];
}

/** GET /api/hotel-bookings(/:id); hotelId is populated with the hotel's name and address. */
export interface HotelBooking {
  _id: string;
  reference?: string | null;
  hotelId: string | { _id: string; name: string; address?: string };
  rooms: BookedRoom[];
  checkInDate: string;
  checkOutDate: string;
  nights: number;
  totalAmount: number;
  currency: string;
  status: HotelBookingStatus;
  holdExpiresAt: string | null;
  refundId?: string | null;
  policy?: HotelPolicy;
  createdAt?: string;
}

/** GET /api/hotel-bookings/:id/refund-preview (HTL-21, PAY-03). */
export interface RefundPreview {
  amount: number;
  currency: string;
  refundPercentage: number;
  daysBeforeStart: number | null;
  appliedTierDaysBefore: number | null;
}

/** A review on GET /api/hotels/:id/reviews (HTL-23, HTL-24). */
export interface HotelReview {
  id: string;
  hotelId: string;
  bookingId: string;
  rating: number;
  comment: string;
  author: { name: string };
  reply: { body: string } | null;
  createdAt: string;
}

export const bookingStatusTone: Record<HotelBookingStatus, "neutral" | "info" | "success" | "warning" | "danger"> = {
  "Pending Payment": "warning",
  Confirmed: "success",
  Completed: "info",
  Expired: "neutral",
  Cancelled: "danger",
};

export function hotelName(b: Pick<HotelBooking, "hotelId">): string {
  return typeof b.hotelId === "object" && b.hotelId ? b.hotelId.name : "Hotel";
}

export function hotelIdOf(b: Pick<HotelBooking, "hotelId">): string {
  return typeof b.hotelId === "object" && b.hotelId ? b.hotelId._id : b.hotelId;
}

/** HTL-21: a Confirmed reservation can be cancelled before its check-in date (UTC calendar day). */
export function canCancel(b: Pick<HotelBooking, "status" | "checkInDate">, now = new Date()): boolean {
  return b.status === "Confirmed" && b.checkInDate.slice(0, 10) > now.toISOString().slice(0, 10);
}

/** "YYYY-MM-DD", or null. */
export function isoDay(v: string | string[] | undefined): string | null {
  const s = Array.isArray(v) ? v[0] : v;
  return s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
}
