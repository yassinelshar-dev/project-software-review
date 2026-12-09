import { routes } from "../routes";
import type { FlightOption, FlightSearchQuery } from "./search-types";

export const optionKey = (option: FlightOption) => `${option.flightId}:${option.cabinId}`;

/** FLT-12: the current booking DTO supports one shared cabin class for both segments. */
export function returnSelectionError(outbound: FlightOption, inbound: FlightOption): string | null {
  if (outbound.flightId === inbound.flightId || outbound.origin.iataCode !== inbound.destination.iataCode || outbound.destination.iataCode !== inbound.origin.iataCode) return "Choose a different flight on the reverse route.";
  if (outbound.cabinClass !== inbound.cabinClass) return `Choose ${outbound.cabinClass} for the return too; booking uses the same cabin class on both flights.`;
  // FLT-12(a) / GEN-06: compare UTC instants, never offset-free local display strings.
  const arrival = Date.parse(outbound.arrivalTime), departure = Date.parse(inbound.departureTime);
  if (!Number.isFinite(arrival) || !Number.isFinite(departure) || departure <= arrival) return "Return flight must depart after the outbound flight arrives.";
  return null;
}

/** The route accepts total travellers (including infants); DOB determines types in Omar's flow. */
export function flightBookingHref(query: FlightSearchQuery, outbound?: FlightOption, inbound?: FlightOption): string | null {
  if (!outbound || (query.tripType === "round-trip" && (!inbound || returnSelectionError(outbound, inbound)))) return null;
  return routes.bookFlight(outbound.flightId, {
    cabin: outbound.cabinClass, passengers: query.adults + query.children + query.infants,
    ...(query.tripType === "round-trip" && inbound ? { returnId: inbound.flightId } : {}),
  });
}
