import { searchAirports } from "./flights/airports";
import { parseFlightSearch } from "./flights/search";
import { hotelDestinations } from "./hotels/destinations";
import { parseHotelSearch, type HotelSearchParams } from "./hotels/search";
import { routes } from "./routes";

export const initialFlightSearch = parseFlightSearch({}, searchAirports).values;
export const initialHotelSearch = parseHotelSearch({}, hotelDestinations).values;

/** Keep repeated values so the existing parsers can reject duplicates (GEN-02). */
export function searchFormParams(data: FormData): HotelSearchParams {
  const params: HotelSearchParams = {};
  for (const [key, value] of data) {
    if (typeof value !== "string") continue;
    const previous = params[key];
    params[key] = previous === undefined ? value : [...(Array.isArray(previous) ? previous : [previous]), value];
  }
  return params;
}

function resultsHref(path: string, query: object | null) {
  if (!query) return null;
  // A new search starts at page one. Only validated, parser-produced fields leave home.
  const params = new URLSearchParams(Object.entries(query).filter(([key]) => key !== "page").map(([key, value]) => [key, String(value)]));
  return `${path}?${params}`;
}

/** FLT-11/12: reuse the merged parser, including origin-local dates and passenger limits. */
export function flightEntrySearch(params: HotelSearchParams, now = new Date()) {
  const state = parseFlightSearch(params, searchAirports, now);
  return { errors: state.errors, href: resultsHref(routes.flights, state.query) };
}

/** HTL-11: occupancy/availability remain backend work; reuse current UTC-today validation. */
export function hotelEntrySearch(params: HotelSearchParams, today = new Date().toISOString().slice(0, 10)) {
  const state = parseHotelSearch(params, hotelDestinations, today);
  return { errors: state.errors, href: resultsHref(routes.hotels, state.query) };
}
