import "./flight-test-loader.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";

// Source imports JSON through Next; provide that one module to Node without changing app/loader code.
const referenceUrl = new URL("../src/app/itineraries/(mine)/_components/reference-data.json", import.meta.url);
const reference = JSON.parse(readFileSync(referenceUrl, "utf8"));
const hooks = registerHooks({ resolve(specifier, context, next) {
  return specifier === "@/app/itineraries/(mine)/_components/reference-data.json" ? { url: referenceUrl.href, shortCircuit: true } : next(specifier, context);
}, load(url, context, next) {
  return url === referenceUrl.href ? { format: "module", shortCircuit: true, source: `export default ${JSON.stringify(reference)};` } : next(url, context);
} });
const { initialFlightSearch, initialHotelSearch, flightEntrySearch, hotelEntrySearch, searchFormParams } = await import("../src/lib/home-search.ts");
hooks.deregister();
const { parseFlightSearch } = await import("../src/lib/flights/search.ts");
const { parseHotelSearch } = await import("../src/lib/hotels/search.ts");
const airports = reference.Airports.map((a) => ({ iataCode: a.iata_code, timeZone: a.time_zone }));
const destinations = { countries: reference.Countries, cities: reference.Cities };
const now = new Date("2026-12-06T12:00:00Z"), today = "2026-12-06";
const flight = { ...initialFlightSearch, departureAirport: "CAI", arrivalAirport: "DXB", departureDate: "2099-01-15", adults: "2", children: "1", infants: "1", cabinClass: "Premium Economy", currency: "EGP" };
const hotel = { ...initialHotelSearch, cityId: "cairo", countryCode: "EG", checkInDate: "2099-01-15", checkOutDate: "2099-01-17", guests: "4", rooms: "2", currency: "EGP" };
const paramsOf = (href) => Object.fromEntries(new URL(href, "http://localhost").searchParams);
const f = (params) => flightEntrySearch(params, now);
const h = (params) => hotelEntrySearch(params, today);

test("home starts with the same empty search defaults as the merged parsers", () => {
  assert.deepEqual(initialFlightSearch, parseFlightSearch({}, airports, now).values);
  assert.deepEqual(initialHotelSearch, parseHotelSearch({}, destinations, today).values);
  assert.equal(initialFlightSearch.tripType, "one-way");
  assert.equal(initialHotelSearch.rooms, "1");
});
test("one-way URL preserves airports, date, all passenger types and exact cabin, accepted by actual parser", () => {
  const result = f(flight), params = paramsOf(result.href);
  assert.deepEqual(result.errors, {}); assert.equal(new URL(result.href, "http://localhost").pathname, "/flights");
  for (const key of ["departureAirport", "arrivalAirport", "departureDate", "adults", "children", "infants", "cabinClass", "tripType"]) assert.equal(params[key], flight[key]);
  assert.equal("returnDate" in params, false); assert.equal("page" in params, false);
  assert.ok(parseFlightSearch(params, airports, now).query);
});
test("round-trip URL preserves return date and never silently becomes one-way", () => {
  const result = f({ ...flight, tripType: "round-trip", returnDate: "2099-01-17" });
  assert.equal(paramsOf(result.href).tripType, "round-trip"); assert.equal(paramsOf(result.href).returnDate, "2099-01-17");
  assert.ok(parseFlightSearch(paramsOf(result.href), airports, now).query);
  assert.equal(f({ ...flight, tripType: "round-trip", returnDate: "" }).href, null);
});
test("one-way URL omits an absent return field, and validator rejects an explicitly supplied stale return", () => {
  const data = new FormData();
  for (const [key, value] of Object.entries(flight)) if (key !== "returnDate") data.append(key, value);
  assert.equal("returnDate" in paramsOf(f(searchFormParams(data)).href), false);
  assert.ok(f({ ...flight, returnDate: "2099-01-17" }).errors.returnDate);
});
test("required flight fields, official distinct airports and real future dates use existing errors", () => {
  const errors = f({ ...initialFlightSearch, currency: "EGP" }).errors;
  for (const key of ["departureAirport", "arrivalAirport", "departureDate"]) assert.ok(errors[key]);
  for (const change of [{ departureAirport: "XXX" }, { arrivalAirport: "CAI" }, { departureDate: "2026-12-05" }, { departureDate: "2099-02-29" }, { tripType: "round-trip", returnDate: "2099-01-14" }]) {
    const result = f({ ...flight, ...change }); assert.equal(result.href, null); assert.ok(Object.keys(result.errors).length);
  }
});
test("flight origin-local today validation is reused across UTC midnight", () => {
  const result = flightEntrySearch({ ...flight, departureDate: "2026-12-06" }, new Date("2026-12-06T23:30:00Z"));
  assert.ok(result.errors.departureDate); // Already 7 December at Cairo.
});
test("existing adult, infant, whole-count, nine-traveller and cabin restrictions stay authoritative", () => {
  for (const change of [{ adults: "0" }, { infants: "3" }, { children: "1.5" }, { adults: "8", children: "1", infants: "1" }, { cabinClass: "premium-economy" }]) assert.equal(f({ ...flight, ...change }).href, null);
  for (const cabinClass of ["", "Economy", "Premium Economy", "Business", "First"]) assert.ok(f({ ...flight, cabinClass }).href);
});
test("hotel URL preserves actual destination/date/count names and is accepted by actual parser", () => {
  const result = h(hotel), params = paramsOf(result.href);
  assert.deepEqual(result.errors, {}); assert.equal(new URL(result.href, "http://localhost").pathname, "/hotels");
  for (const key of ["cityId", "countryCode", "checkInDate", "checkOutDate", "guests", "rooms"]) assert.equal(params[key], hotel[key]);
  assert.equal("checkIn" in params, false); assert.equal("checkOut" in params, false); assert.equal("page" in params, false);
  assert.ok(parseHotelSearch(params, destinations, today).query);
});
test("hotel accepts city-only or country-only and rejects missing/unknown/mismatched destinations", () => {
  assert.ok(h({ ...hotel, countryCode: "" }).href); assert.ok(h({ ...hotel, cityId: "" }).href);
  for (const change of [{ cityId: "", countryCode: "" }, { cityId: "invented" }, { countryCode: "ZZ" }, { countryCode: "AE" }]) assert.equal(h({ ...hotel, ...change }).href, null);
});
test("hotel dates/counts use merged validation and do not invent occupancy limits", () => {
  for (const change of [{ checkInDate: "" }, { checkOutDate: "" }, { checkInDate: "2026-12-05" }, { checkOutDate: "2099-01-15" }, { checkOutDate: "2099-02-29" }, { guests: "0" }, { guests: "1.5" }, { rooms: "0" }, { rooms: "9007199254740992" }]) assert.equal(h({ ...hotel, ...change }).href, null);
  assert.ok(h({ ...hotel, guests: "8", rooms: "2" }).href); // Backend decides combined occupancy.
});
test("flight and hotel drafts cannot leak each other's fields into the results URL", () => {
  const flightParams = paramsOf(f({ ...flight, cityId: "cairo", guests: "4", rooms: "2", checkInDate: "2099-01-15", checkOutDate: "2099-01-17" }).href);
  for (const key of ["cityId", "guests", "rooms", "checkInDate", "checkOutDate"]) assert.equal(key in flightParams, false);
  const hotelParams = paramsOf(h({ ...hotel, departureAirport: "CAI", returnDate: "2099-01-17", infants: "1", cabinClass: "First" }).href);
  for (const key of ["departureAirport", "returnDate", "infants", "cabinClass"]) assert.equal(key in hotelParams, false);
});
test("FormData preserves duplicate fields for actual parser rejection", () => {
  const data = new FormData(); for (const [key, value] of Object.entries(flight)) data.append(key, value);
  data.append("departureAirport", "JFK");
  assert.deepEqual(searchFormParams(data).departureAirport, ["CAI", "JFK"]);
  assert.equal(f(searchFormParams(data)).href, null);
});
test("public routes, EGP and pagination defaults match existing results contracts", () => {
  const result = f({ ...flight, page: "5" });
  assert.equal(paramsOf(result.href).currency, "EGP");
  assert.equal(parseFlightSearch(paramsOf(result.href), airports, now).query.page, 1);
  assert.equal(h({ ...hotel, currency: "USD" }).href, null); assert.equal(f({ ...flight, currency: "USD" }).href, null);
});
