import type { SearchAirport, CabinClass } from "./search-types";
import { CABIN_CLASSES } from "./search-types";

export const FLIGHT_STATUSES = ["Scheduled", "Departed", "Cancelled"] as const;
export type FlightStatus = (typeof FLIGHT_STATUSES)[number];
export interface AssignedAirline { _id: string; name: string; status: "active" | "deactivated"; currency: string }
export interface ManagedCabin {
  _id: string; flightId: string; cabinClass: CabinClass; seatCount: number;
  bookedSeats: number; heldSeats: number; seatsRemaining?: number;
  price: number; freeBaggage: number; maxBagWeightKg: number;
}
export interface ManagedFlight {
  _id: string; airlineId: string; flightNumber: string;
  departureAirport: string; arrivalAirport: string; departureTime: string; arrivalTime: string;
  departureDate: string; status: FlightStatus; currency: string;
  origin: SearchAirport | null; destination: SearchAirport | null;
  departureLocal: string | null; arrivalLocal: string | null; cabins: ManagedCabin[];
}
export type FlightDraft = Record<"flightNumber" | "departureAirport" | "arrivalAirport" | "departureLocal" | "arrivalLocal" | "departureOffset" | "arrivalOffset", string>;
export type CabinDraft = Record<"cabinClass" | "seatCount" | "price" | "freeBaggage" | "maxBagWeightKg", string>;
export type FieldErrors = Record<string, string>;
export const blankFlight: FlightDraft = { flightNumber: "", departureAirport: "", arrivalAirport: "", departureLocal: "", arrivalLocal: "", departureOffset: "", arrivalOffset: "" };
export const blankCabin: CabinDraft = { cabinClass: "", seatCount: "", price: "", freeBaggage: "", maxBagWeightKg: "" };

// Keep PR 7's URLs separate from PR #67's profile/policy implementation.
export const managementRoutes = {
  flights: "/moderator/airline/flights",
  list: (page = 1, status = "") => `/moderator/airline/flights?${new URLSearchParams({ ...(status ? { status } : {}), page: String(page) })}`,
};

/** GEN-06: never interpret an offset-free wall time in the browser's zone. */
export function airportWallTime(instant: number, timeZone: string): string {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(instant).map((p) => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}`;
}

/** FLT-03 / GEN-06: same gap/fold contract as catalogue-validation.localToUtc. Backend converts/stores UTC. */
export function airportInstant(value: string, timeZone: string): number {
  const match = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?)([+-]\d{2}:\d{2})?$/.exec(value);
  if (!match) throw new Error("Enter a local date and time, with an optional UTC offset such as +02:00.");
  const wall = match[1].length === 16 ? `${match[1]}:00` : match[1];
  const nominal = Date.parse(`${wall}Z`);
  if (!Number.isFinite(nominal) || new Date(nominal).toISOString().slice(0, 19) !== wall) throw new Error("Enter a valid calendar date and time.");
  if (match[2]) {
    const instant = Date.parse(`${wall}${match[2]}`);
    if (!Number.isFinite(instant) || airportWallTime(instant, timeZone) !== wall) throw new Error("The UTC offset does not match this airport's time zone at that date and time.");
    return instant;
  }
  const offsets = new Set<number>();
  for (let hours = -48; hours <= 48; hours += 6) {
    const sample = nominal + hours * 3_600_000;
    offsets.add(Date.parse(`${airportWallTime(sample, timeZone)}Z`) - sample);
  }
  const matches = [...offsets].map((offset) => nominal - offset).filter((instant) => airportWallTime(instant, timeZone) === wall);
  if (matches.length !== 1) throw new Error("This local time is nonexistent or repeated due to daylight saving. Choose another time or supply a matching UTC offset.");
  return matches[0];
}

function timeDraft(iso: string, zone: string | undefined) {
  if (!zone) return { local: "", offset: "" };
  const instant = Date.parse(iso), local = airportWallTime(instant, zone);
  const minutes = (Date.parse(`${local}Z`) - instant) / 60000;
  const abs = Math.abs(minutes);
  return { local, offset: `${minutes < 0 ? "-" : "+"}${String(Math.floor(abs / 60)).padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}` };
}
export function flightDraft(flight: ManagedFlight): FlightDraft {
  const departure = timeDraft(flight.departureTime, flight.origin?.timeZone), arrival = timeDraft(flight.arrivalTime, flight.destination?.timeZone);
  return { flightNumber: flight.flightNumber, departureAirport: flight.departureAirport, arrivalAirport: flight.arrivalAirport, departureLocal: departure.local, arrivalLocal: arrival.local, departureOffset: departure.offset, arrivalOffset: arrival.offset };
}

export function flightValues(draft: FlightDraft, airports: SearchAirport[], existing?: ManagedFlight, now = Date.now()) {
  const errors: FieldErrors = {};
  const body: Record<string, string> = {};
  if (!existing) {
    if (!draft.flightNumber.trim()) errors.flightNumber = "Enter a flight number.";
    body.flightNumber = draft.flightNumber.trim();
  }
  const instants: number[] = [];
  for (const side of ["departure", "arrival"] as const) {
    const airportKey = `${side}Airport` as const, localKey = `${side}Local` as const, offsetKey = `${side}Offset` as const;
    const airport = airports.find((a) => a.iataCode === draft[airportKey]);
    if (!airport) errors[airportKey] = "Choose an official airport.";
    const value = draft[localKey] + draft[offsetKey].trim();
    if (!draft[localKey]) errors[localKey] = "Enter the airport-local date and time.";
    else if (airport) {
      try { instants.push(airportInstant(value, airport.timeZone)); }
      catch (e) { errors[localKey] = e instanceof Error ? e.message : "Invalid airport-local time."; }
    }
    if (!existing || draft[airportKey] !== existing[airportKey]) body[airportKey] = draft[airportKey];
    // Send a local time with an airport change; otherwise omit unchanged instants, including DST folds.
    if (!existing || draft[airportKey] !== existing[airportKey] || (instants.length === (side === "departure" ? 1 : 2) && instants.at(-1) !== Date.parse(existing[`${side}Time`]))) body[localKey] = value;
  }
  if (draft.departureAirport && draft.departureAirport === draft.arrivalAirport) errors.arrivalAirport = "Departure and arrival airports must differ."; // FLT-03
  if (instants.length === 2) {
    if (instants[0] <= now) errors.departureLocal = "Departure must be in the future.";
    if (instants[1] <= instants[0]) errors.arrivalLocal = "Arrival must be after departure in absolute time.";
  }
  if (existing && !Object.keys(body).length && !Object.keys(errors).length) errors.form = "Change at least one schedule field.";
  return { body, errors };
}

export function cabinDraft(cabin: ManagedCabin): CabinDraft {
  return { cabinClass: cabin.cabinClass, seatCount: String(cabin.seatCount), price: String(cabin.price), freeBaggage: String(cabin.freeBaggage), maxBagWeightKg: String(cabin.maxBagWeightKg) };
}
export function cabinValues(draft: CabinDraft, cabins: ManagedCabin[], existing?: ManagedCabin) {
  const errors: FieldErrors = {};
  const body: Record<string, string | number> = {};
  if (!existing) {
    if (!CABIN_CLASSES.includes(draft.cabinClass as CabinClass)) errors.cabinClass = "Choose a cabin class.";
    else if (cabins.some((c) => c.cabinClass === draft.cabinClass)) errors.cabinClass = "This cabin class already exists on this flight."; // FLT-04
    body.cabinClass = draft.cabinClass;
  }
  for (const key of ["seatCount", "price", "freeBaggage", "maxBagWeightKg"] as const) {
    const value = Number(draft[key]);
    const whole = key === "seatCount" || key === "freeBaggage", min = key === "freeBaggage" ? 0 : Number.MIN_VALUE;
    if (!draft[key].trim() || !Number.isFinite(value) || value < min || (whole && !Number.isSafeInteger(value))) errors[key] = whole ? `Enter a whole number ${key === "freeBaggage" ? "of zero or more" : "greater than zero"}.` : "Enter a finite number greater than zero.";
    else if (!existing || value !== existing[key]) body[key] = value;
  }
  // FLT-05: advisory snapshot only. Backend atomically checks concurrent holds/bookings.
  if (existing && Number(draft.seatCount) < existing.bookedSeats + existing.heldSeats) errors.seatCount = `Capacity must be at least ${existing.bookedSeats + existing.heldSeats} (booked + held).`;
  if (existing && !Object.keys(body).length && !Object.keys(errors).length) errors.form = "Change at least one cabin field.";
  return { body, errors };
}

/** FLT-30: eligibility uses the backend's effective status; no frontend lifecycle projection. */
export function canManageFlight(flight: ManagedFlight, airline: AssignedAirline) {
  return flight.airlineId === airline._id && flight.status === "Scheduled";
}
