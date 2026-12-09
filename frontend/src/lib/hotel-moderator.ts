/**
 * Hotel moderator dashboard (Mohamed Hashad: HTL-01..HTL-10, HTL-22, HTL-26).
 * Types mirror the backend's /api/hotels/* responses.
 */
import type { PaginationMeta } from "./api/types";
import type { HotelBooking, HotelDetails, HotelReview } from "./hotel-bookings";

/** GET /api/hotels/:id: the full profile the moderator edits (HTL-01). */
export interface HotelProfile extends HotelDetails {
  description?: string;
  amenities?: string[];
}

/** One date range on GET /api/hotels/:id/availability (HTL-08). endDate is exclusive. */
export interface CalendarRange {
  startDate: string;
  endDate: string;
  status: "Available" | "Booked" | "Blocked";
  bookingId?: string;
  reference?: string | null;
  bookingStatus?: string;
}

export interface CalendarRoom {
  roomId: string;
  roomNumber: string;
  type: string;
  status: "active" | "deactivated";
  beds: number;
  maxOccupancy: number;
  pricePerNight: number;
  ranges: CalendarRange[];
}

/** GET /api/hotels/:id/reservations (HTL-22): the guest is populated with their name only. */
export interface HotelReservation extends Omit<HotelBooking, "hotelId"> {
  userId: { _id: string; name: string } | string | null;
}

export interface HotelReviewsPage {
  averageRating: number | null;
  ratingCount: number;
  items: HotelReview[];
  meta: PaginationMeta;
}

/** Dashboard sections; Rooms and Reservations match the header links in nav-links.ts. */
export const DASHBOARD_TABS = [
  { value: "profile", label: "Hotel & photos", href: "/moderator/hotel" },
  { value: "rooms", label: "Rooms & availability", href: "/moderator/hotel/rooms" },
  { value: "policies", label: "Policies", href: "/moderator/hotel/policies" },
  { value: "reservations", label: "Reservations", href: "/moderator/hotel/reservations" },
  { value: "reviews", label: "Reviews", href: "/moderator/hotel/reviews" },
] as const;

export type DashboardTab = (typeof DASHBOARD_TABS)[number]["value"];

export function guestName(r: Pick<HotelReservation, "userId">): string {
  return typeof r.userId === "object" && r.userId ? r.userId.name : "Deleted user";
}

/** "YYYY-MM-DD" n days after `from` (UTC). */
export function addDays(from: string, n: number): string {
  const d = new Date(`${from}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
