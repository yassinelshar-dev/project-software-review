import { UserRole } from "./api/types";

/**
 * The agreed page URLs (team contract, Milestone 2). Link to pages through
 * these helpers so a renamed route only changes here.
 */
export const routes = {
  home: "/",
  login: (returnTo?: string) => (returnTo ? `/login?returnTo=${encodeURIComponent(returnTo)}` : "/login"),
  register: "/register",
  forgotPassword: "/forgot-password",
  changePassword: "/change-password",
  terms: "/terms",
  account: "/account",
  accountSecurity: "/account/security",
  notifications: "/notifications",

  // Yassin Shawr: search and hotel details
  flights: "/flights",
  flight: (id: string) => `/flights/${id}`,
  hotels: "/hotels",
  hotel: (id: string) => `/hotels/${id}`,

  // Omar Hashem: flight booking. /flights/[id]/book?cabin=&passengers= (&returnId= for a return flight)
  bookFlight: (id: string, q: { cabin: string; passengers: number; returnId?: string }) =>
    `/flights/${id}/book?${new URLSearchParams(
      Object.entries(q).filter(([, v]) => v !== undefined) as [string, string][],
    ).toString()}`,
  myFlightBookings: "/bookings/flights",

  // Mohamed Hashad: hotel booking. /hotels/[id]/book?checkIn=&checkOut=&rooms=
  bookHotel: (id: string, q: { checkIn: string; checkOut: string; rooms: number }) =>
    `/hotels/${id}/book?${new URLSearchParams(
      Object.entries(q).map(([k, v]) => [k, String(v)]),
    ).toString()}`,
  myHotelBookings: "/bookings/hotels",
  myHotelBooking: (id: string) => `/bookings/hotels/${id}`,

  // Nour Nayer: my itineraries (private)
  myItineraries: "/itineraries",
  itinerary: (id: string) => `/itineraries/${id}`,

  // Roba Mazen: public itineraries and the blog
  publicItineraries: "/itineraries/public",
  publicItinerary: (id: string) => `/itineraries/public/${id}`,
  blog: "/blog",
  post: (id: string) => `/blog/${id}`,
  newPost: "/blog/new",
  myPosts: "/blog/mine",
  editPost: (id: string) => `/blog/${id}/edit`,
  blogTag: (tag: string) => `/blog/tags/${encodeURIComponent(tag.trim().toLowerCase())}`,
  author: (id: string) => `/authors/${id}`,

  // Youssef Khafagy: favourites
  favourites: "/favourites",

  // Moderators and admin
  airlineDashboard: "/moderator/airline",
  airlineFlightBookings: (flightId: string) => `/moderator/airline/flights/${flightId}/bookings`,
  hotelDashboard: "/moderator/hotel",
  admin: "/admin",
} as const;

/** Where each role lands after logging in (and the logo link). */
export function homeFor(role: UserRole | undefined): string {
  switch (role) {
    case UserRole.ADMIN:
      return routes.admin;
    case UserRole.AIRLINE_MODERATOR:
      return routes.airlineDashboard;
    case UserRole.HOTEL_MODERATOR:
      return routes.hotelDashboard;
    default:
      return routes.home;
  }
}

/**
 * Pages that need a login. proxy.ts sends a visitor without a session cookie
 * to the login page first (ACC-10); the role itself is checked on the server
 * by requireRole() in the area's layout. Add your area here when it needs login.
 */
export const LOGIN_REQUIRED: RegExp[] = [
  /^\/account(\/|$)/,
  /^\/change-password(\/|$)/,
  /^\/notifications(\/|$)/,
  /^\/favourites(\/|$)/,
  /^\/bookings(\/|$)/,
  /^\/admin(\/|$)/,
  /^\/moderator(\/|$)/,
  /^\/(flights|hotels)\/[^/]+\/book(\/|$)/,
  /^\/itineraries(\/(?!public(\/|$)).*)?$/,
  /^\/blog\/new(\/|$)/,
  /^\/blog\/mine(\/|$)/,
  /^\/blog\/[^/]+\/edit(\/|$)/,
];

export function needsLogin(pathname: string): boolean {
  return LOGIN_REQUIRED.some((r) => r.test(pathname));
}

/** Only same-site relative paths may be used as a return address (ACC-10). */
export function safeReturnTo(value: string | null | undefined): string | null {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return null;
  if (value.startsWith("/login") || value.startsWith("/session/")) return null;
  return value;
}
