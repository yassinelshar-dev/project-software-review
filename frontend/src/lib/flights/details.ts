import type { FlightCabin, FlightDetails } from "./detail-types";

export type DetailParams = Record<string, string | string[] | undefined>;
const CABINS = ["Economy", "Premium Economy", "Business", "First"];

export function isFlightId(id: string): boolean {
  return /^[a-f\d]{24}$/i.test(id);
}

/** GEN-06: never interpret offset-free API display strings as browser-local instants. */
export function flightInstant(value: string): number {
  return /T.*(?:Z|[+-]\d{2}:\d{2})$/i.test(value) ? Date.parse(value) : NaN;
}

export function flightBookingIssue(flight: FlightDetails, now: number): string | null {
  // FLT-30: a stale Scheduled response must not enable a past departure.
  if (flight.status === "Cancelled") return "This flight is cancelled. Booking is unavailable.";
  if (flight.status === "Departed" || flightInstant(flight.departureTime) <= now) return "This flight has departed. Booking is unavailable.";
  if (flight.status !== "Scheduled" || !Number.isFinite(flightInstant(flight.departureTime))) return "Booking is unavailable for this flight.";
  // PAY-04: EGP is the backend's configured single platform currency; never relabel foreign fares.
  if (flight.airline.currency !== "EGP") return "Booking is unavailable because the fare currency could not be verified.";
  return null;
}

export function cabinBookingIssue(cabin: FlightCabin): string | null {
  if (cabin.seatsRemaining === 0) return "Sold out";
  if (!Number.isSafeInteger(cabin.seatsRemaining) || cabin.seatsRemaining! < 0) return "Availability unavailable";
  if (!CABINS.includes(cabin.cabinClass) || !Number.isFinite(cabin.price) || cabin.price < 0) return "Cabin unavailable";
  return null;
}

export function detailContext(params: DetailParams) {
  const one = (key: string) => typeof params[key] === "string" ? params[key] : undefined;
  const cabin = one("cabin") ?? "";
  const passengers = one("passengers") ?? "1";
  const errors: Record<string, string> = {};
  // GEN-02: reject repeated preferences rather than silently using the first value.
  for (const key of ["cabin", "passengers", "returnTo", "returnId", "outboundId", "tripType", "returnDate"]) {
    if (Array.isArray(params[key])) errors[key] = "Use this parameter only once.";
  }
  if (cabin && !CABINS.includes(cabin)) errors.cabin = "Choose one of the listed cabins.";
  if (!/^[1-9]$/.test(passengers)) errors.passengers = "Enter 1 to 9 travellers, including infants.";
  if (params.tripType !== undefined && !["one-way", "round-trip"].includes(one("tripType") ?? "")) errors.tripType = "Return to search to check your trip type.";
  let searchHref = "/flights";
  const returnTo = one("returnTo");
  if (returnTo?.startsWith("/flights?")) {
    const url = new URL(returnTo, "https://flight-details.invalid");
    if (url.origin === "https://flight-details.invalid" && url.pathname === "/flights") searchHref = url.pathname + url.search;
  }
  // FLT-12: PR 3's selected segments live in client state. Never discard a return selection.
  const searchParams = new URL(searchHref, "https://flight-details.invalid").searchParams;
  const roundTrip = ["returnId", "outboundId", "returnDate"].some((key) => params[key] !== undefined || searchParams.has(key))
    || params.tripType === "round-trip"
    || searchParams.getAll("tripType").some((value) => value !== "one-way");
  return { cabin, passengers, errors, searchHref, roundTrip };
}
