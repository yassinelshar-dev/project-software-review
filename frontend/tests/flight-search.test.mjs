import "./flight-test-loader.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const { parseFlightSearch, airportToday } = await import("../src/lib/flights/search.ts");
const { flightBookingHref, returnSelectionError, optionKey } = await import("../src/lib/flights/selection.ts");
const { routes, needsLogin, safeReturnTo } = await import("../src/lib/routes.ts");
const { localTime } = await import("../src/lib/flights/format.ts");
const reference = JSON.parse(readFileSync(new URL("../src/app/itineraries/(mine)/_components/reference-data.json", import.meta.url), "utf8"));
const airports = reference.Airports.map((a) => ({ iataCode: a.iata_code, name: a.name, timeZone: a.time_zone }));
const valid = { departureAirport: "CAI", arrivalAirport: "DXB", departureDate: "2099-01-15", adults: "2", children: "1", infants: "1" };
const parse = (params) => parseFlightSearch(params, airports, new Date("2026-12-05T12:00:00Z"));
const out = { flightId: "000000000000000000000001", cabinId: "000000000000000000000002", cabinClass: "Economy", origin: { iataCode: "CAI" }, destination: { iataCode: "DXB" }, departureTime: "2099-01-15T06:00:00Z", arrivalTime: "2099-01-15T10:00:00Z" };
const back = { ...out, flightId: "000000000000000000000003", cabinId: "000000000000000000000004", origin: out.destination, destination: out.origin, departureTime: "2099-01-16T10:00:00Z", arrivalTime: "2099-01-16T14:00:00Z" };
const round = parse({ ...valid, tripType: "round-trip", returnDate: "2099-01-16" }).query;

test("initial state does not query or validate", () => {
  assert.deepEqual(parse({}).errors, {});
  assert.equal(parse({}).attempted, false);
  assert.equal(parse({}).query, null);
});
test("valid one-way uses supported API defaults, strips unknown URL parameters and omits return date", () => {
  assert.deepEqual(parse({ ...valid, tracking: "ignored" }).query, {
    departureAirport: "CAI", arrivalAirport: "DXB", departureDate: "2099-01-15", tripType: "one-way",
    adults: 2, children: 1, infants: 1, sortBy: "price", sortOrder: "asc", currency: "EGP", page: 1,
  });
});
test("round-trip allows the same date and requires a real return date no earlier than departure", () => {
  assert.ok(round);
  assert.ok(parse({ ...valid, tripType: "round-trip", returnDate: valid.departureDate }).query);
  for (const returnDate of [undefined, "", "2099-01-14", "2099-02-29", "tomorrow"]) assert.equal(parse({ ...valid, tripType: "round-trip", returnDate }).query, null);
  assert.equal(parse({ ...valid, returnDate: "2099-01-16" }).query, null);
  assert.equal(parse({ ...valid, tripType: "return" }).query, null);
});
test("invalid, missing and identical airports are rejected", () => {
  for (const change of [{ departureAirport: "ZZZ" }, { arrivalAirport: "" }, { departureAirport: "" }, { arrivalAirport: "CAI" }, { departureAirport: "cai" }]) assert.equal(parse({ ...valid, ...change }).query, null);
});
test("invalid/missing/past departure dates are rejected", () => {
  for (const departureDate of ["", "2026-12-04", "2099-02-29", "2099-13-01", "2099-01-15T00:00:00Z"]) assert.equal(parse({ ...valid, departureDate }).query, null);
});
test("today uses origin timezone on either side of UTC midnight", () => {
  const now = new Date("2026-12-05T23:30:00Z");
  assert.equal(airportToday("Asia/Dubai", now), "2026-12-06");
  assert.equal(airportToday("America/New_York", now), "2026-12-05");
  assert.equal(parseFlightSearch({ ...valid, departureAirport: "DXB", arrivalAirport: "CAI", departureDate: "2026-12-05" }, airports, now).query, null);
  assert.ok(parseFlightSearch({ ...valid, departureAirport: "JFK", departureDate: "2026-12-05" }, airports, now).query);
});
for (const key of ["adults", "children", "infants", "page"]) test(`rejects malformed ${key}`, () => {
  for (const value of ["-1", "1.5", "NaN", "Infinity", "0x10", "9007199254740992", ""]) assert.equal(parse({ ...valid, [key]: value }).query, null, `${key}=${value}`);
});
test("requires an adult, infants <= adults and no more than nine travellers", () => {
  for (const counts of [{ adults: "0" }, { infants: "3" }, { adults: "8", children: "1", infants: "1" }]) assert.equal(parse({ ...valid, ...counts }).query, null);
  assert.ok(parse({ ...valid, adults: "9", children: "0", infants: "0" }).query);
});
test("rejects repeated supported URL parameters including blank duplicate returnDate", () => {
  for (const key of [...Object.keys(parse({}).values), "currency", "page"]) {
    const result = parse({ ...valid, [key]: [valid[key] ?? "", ""] });
    assert.equal(result.query, null, key);
    assert.match(result.errors[key], /only once/);
  }
});
test("all supported cabin classes and all sort combinations are accepted", () => {
  for (const cabinClass of ["Economy", "Premium Economy", "Business", "First"]) assert.equal(parse({ ...valid, cabinClass }).query.cabinClass, cabinClass);
  for (const sortBy of ["price", "duration", "departureTime"]) for (const sortOrder of ["asc", "desc"]) assert.ok(parse({ ...valid, sortBy, sortOrder }).query);
  for (const invalid of [{ cabinClass: "economy" }, { sortBy: "rating" }, { sortOrder: "up" }, { currency: "USD" }]) assert.equal(parse({ ...valid, ...invalid }).query, null);
});
test("inclusive price limits preserve zero and fractional fare values without rounding", () => {
  const query = parse({ ...valid, minPrice: "0", maxPrice: "1000.125", sortBy: "duration", sortOrder: "desc", page: "2" }).query;
  assert.equal(query.minPrice, 0);
  assert.equal(query.maxPrice, 1000.125);
  assert.equal(query.page, 2);
  for (const invalid of [{ minPrice: "2", maxPrice: "1" }, { minPrice: "-1" }, { maxPrice: "Infinity" }, { minPrice: "0x10" }, { page: "0" }, { page: "9007199254740991" }]) assert.equal(parse({ ...valid, ...invalid }).query, null);
});
test("airport times use UTC instants and explicit zones irrespective of viewer timezone", () => {
  assert.match(localTime("2099-01-15T06:00:00Z", "Africa/Cairo"), /08:00/);
  assert.match(localTime("2099-01-15T10:00:00Z", "Asia/Dubai"), /14:00/);
  assert.match(localTime("2099-01-15T06:00:00Z", null), /06:00.*UTC/);
});
test("one-way handoff preserves total travellers including infants and chosen cabin", () => {
  const href = flightBookingHref(parse(valid).query, { ...out, cabinClass: "Premium Economy" });
  assert.equal(href, routes.bookFlight(out.flightId, { cabin: "Premium Economy", passengers: 4 }));
  assert.equal(new URL(href, "http://localhost").searchParams.has("returnId"), false);
});
test("round-trip handoff requires both legs and transfers one shared cabin with returnId", () => {
  assert.equal(flightBookingHref(round), null);
  assert.equal(flightBookingHref(round, out), null);
  assert.equal(flightBookingHref(round, out, back), routes.bookFlight(out.flightId, { cabin: "Economy", passengers: 4, returnId: back.flightId }));
  assert.notEqual(optionKey(out), optionKey({ ...out, cabinId: "another" }));
});
test("rejects mismatched cabins, duplicate flights, wrong routes and invalid return chronology", () => {
  for (const invalid of [
    { ...back, cabinClass: "Business" }, { ...back, flightId: out.flightId }, { ...back, destination: out.destination },
    { ...back, departureTime: out.arrivalTime }, { ...back, departureTime: "2099-01-15T09:59:59Z" }, { ...back, departureTime: "invalid" },
  ]) { assert.ok(returnSelectionError(out, invalid)); assert.equal(flightBookingHref(round, out, invalid), null); }
  assert.equal(returnSelectionError(out, { ...back, departureTime: "2099-01-15T14:01:00+04:00" }), null);
});
test("legacy booking routes, itinerary details URLs and login-return contracts remain compatible", () => {
  assert.equal(routes.bookFlight(out.flightId, { cabin: "Economy", passengers: 1 }), `/flights/${out.flightId}/book?cabin=Economy&passengers=1`);
  assert.equal(routes.flight(out.flightId), `/flights/${out.flightId}`);
  const href = flightBookingHref(round, out, back);
  assert.ok(needsLogin(new URL(href, "http://localhost").pathname));
  assert.equal(safeReturnTo(href), href);
  assert.equal(new URL(routes.login(href), "http://localhost").searchParams.get("returnTo"), href);
});
