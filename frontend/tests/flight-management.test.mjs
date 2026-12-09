import assert from "node:assert/strict";
import { test } from "node:test";
import { airportInstant, airportWallTime, blankCabin, blankFlight, cabinValues, canManageFlight, flightDraft, flightValues, managementRoutes } from "../src/lib/flights/management.ts";

const airports = [
  { iataCode: "CAI", timeZone: "Africa/Cairo" },
  { iataCode: "DXB", timeZone: "Asia/Dubai" },
  { iataCode: "JFK", timeZone: "America/New_York" },
];
const draft = { ...blankFlight, flightNumber: " SA123 ", departureAirport: "CAI", arrivalAirport: "DXB", departureLocal: "2099-01-15T10:00", arrivalLocal: "2099-01-15T14:00" };
const flight = {
  _id: "1", airlineId: "assigned", flightNumber: "SA123", status: "Scheduled",
  departureAirport: "CAI", arrivalAirport: "DXB", departureTime: "2099-01-15T08:00:00Z", arrivalTime: "2099-01-15T10:00:00Z", origin: airports[0], destination: airports[1],
};
const cabin = { _id: "c", cabinClass: "Economy", seatCount: 10, bookedSeats: 3, heldSeats: 2, price: 1234.125, freeBaggage: 1, maxBagWeightKg: 23 };
const cabinInput = { ...blankCabin, cabinClass: "Economy", seatCount: "10", price: "1234.125", freeBaggage: "1", maxBagWeightKg: "23" };

test("flight creation sends local strings, supported fields and trimmed number", () => {
  assert.deepEqual(flightValues(draft, airports), { errors: {}, body: { flightNumber: "SA123", departureAirport: "CAI", departureLocal: draft.departureLocal, arrivalAirport: "DXB", arrivalLocal: draft.arrivalLocal } });
  assert.equal("airlineId" in flightValues(draft, airports).body, false);
});
test("all flight fields are required and airports use verified reference records", () => {
  const errors = flightValues(blankFlight, airports).errors;
  for (const key of ["flightNumber", "departureAirport", "arrivalAirport", "departureLocal", "arrivalLocal"]) assert.ok(errors[key]);
  assert.ok(flightValues({ ...draft, arrivalAirport: "XXX" }, airports).errors.arrivalAirport);
  assert.ok(flightValues({ ...draft, arrivalAirport: "CAI" }, airports).errors.arrivalAirport);
});
test("future departure and absolute arrival validation use airport zones", () => {
  assert.ok(flightValues(draft, airports, undefined, Date.parse("2099-01-15T08:00:00Z")).errors.departureLocal);
  // Later wall time in Dubai is still earlier in UTC than departure from Cairo.
  assert.ok(flightValues({ ...draft, arrivalLocal: "2099-01-15T11:00" }, airports).errors.arrivalLocal);
  assert.ok(flightValues({ ...draft, arrivalLocal: "2099-01-15T12:00" }, airports).errors.arrivalLocal);
});
test("timezone conversion is independent of the host timezone", () => {
  for (const zone of ["Pacific/Honolulu", "Asia/Tokyo", "UTC"]) {
    const previous = process.env.TZ;
    try {
      process.env.TZ = zone;
      assert.equal(airportInstant("2099-01-15T10:00", "Africa/Cairo"), Date.parse("2099-01-15T08:00Z"));
      assert.equal(airportWallTime(Date.parse("2099-01-15T10:00Z"), "Asia/Dubai"), "2099-01-15T14:00:00");
    } finally { if (previous === undefined) delete process.env.TZ; else process.env.TZ = previous; }
  }
});
test("local calendar, UTC Z and malformed offset are rejected", () => {
  for (const value of ["2028-02-30T10:00", "2028-01-01T25:00", "2028-01-01T10:00Z", "2028-01-01T10:00+25:00", "", "2028-01-01"]) assert.throws(() => airportInstant(value, "Africa/Cairo"));
});
test("DST gaps and repeated times need a valid explicit offset", () => {
  assert.throws(() => airportInstant("2027-03-14T02:30", "America/New_York"), /nonexistent or repeated/);
  assert.throws(() => airportInstant("2027-11-07T01:30", "America/New_York"), /nonexistent or repeated/);
  assert.equal(airportInstant("2027-11-07T01:30-04:00", "America/New_York"), Date.parse("2027-11-07T05:30Z"));
  assert.equal(airportInstant("2027-11-07T01:30-05:00", "America/New_York"), Date.parse("2027-11-07T06:30Z"));
  assert.throws(() => airportInstant("2027-11-07T01:30+02:00", "America/New_York"), /offset does not match/);
});
test("schedule edit sends only changed mutable fields", () => {
  const initial = flightDraft(flight);
  assert.match(flightValues(initial, airports, flight).errors.form, /Change/);
  const result = flightValues({ ...initial, arrivalLocal: "2099-01-15T15:00" }, airports, flight);
  assert.deepEqual(result.body, { arrivalLocal: "2099-01-15T15:00+04:00" });
  assert.deepEqual(result.errors, {});
  const changed = flightValues({ ...initial, departureAirport: "JFK", departureLocal: "2099-01-15T01:00", departureOffset: "-05:00" }, airports, flight);
  assert.deepEqual(changed.body, { departureAirport: "JFK", departureLocal: "2099-01-15T01:00-05:00" });
  assert.equal("flightNumber" in changed.body, false);
  assert.equal("airlineId" in changed.body, false);
});
test("editing a repeated time preserves its original instant", () => {
  for (const iso of ["2099-11-01T05:30:00Z", "2099-11-01T06:30:00Z"]) {
    const current = { ...flight, origin: airports[2], departureAirport: "JFK", departureTime: iso, arrivalTime: "2099-11-01T15:00:00Z" };
    const initial = flightDraft(current);
    assert.equal(airportInstant(initial.departureLocal + initial.departureOffset, "America/New_York"), Date.parse(iso));
    assert.equal("departureLocal" in flightValues(initial, airports, current).body, false);
  }
});
test("all four exact cabin values and decimal prices/weights are supported", () => {
  for (const cabinClass of ["Economy", "Premium Economy", "Business", "First"]) {
    const result = cabinValues({ ...cabinInput, cabinClass, freeBaggage: "0", maxBagWeightKg: "23.5" }, []);
    assert.deepEqual(result.errors, {});
    assert.deepEqual(result.body, { cabinClass, seatCount: 10, price: 1234.125, freeBaggage: 0, maxBagWeightKg: 23.5 });
  }
});
test("cabin uniqueness and exact enum values are enforced", () => {
  assert.ok(cabinValues(cabinInput, [cabin]).errors.cabinClass);
  assert.ok(cabinValues({ ...cabinInput, cabinClass: "premium-economy" }, []).errors.cabinClass);
});
for (const key of ["seatCount", "price", "freeBaggage", "maxBagWeightKg"]) {
  for (const value of ["", " ", "-1", "NaN", "Infinity", "1e309"]) test(`cabin ${key} rejects ${JSON.stringify(value)}`, () => assert.ok(cabinValues({ ...cabinInput, [key]: value }, []).errors[key]));
}
test("whole seat/bag counts, positive capacity/price/weight and nonnegative free bags", () => {
  for (const key of ["seatCount", "freeBaggage"]) for (const value of ["1.5", "9007199254740992"]) assert.ok(cabinValues({ ...cabinInput, [key]: value }, []).errors[key]);
  for (const key of ["seatCount", "price", "maxBagWeightKg"]) assert.ok(cabinValues({ ...cabinInput, [key]: "0" }, []).errors[key]);
  assert.equal(cabinValues({ ...cabinInput, freeBaggage: "0" }, []).errors.freeBaggage, undefined);
});
test("capacity cannot fall below booked plus held; equal capacity is valid", () => {
  assert.ok(cabinValues({ ...cabinInput, seatCount: "4" }, [cabin], cabin).errors.seatCount);
  assert.deepEqual(cabinValues({ ...cabinInput, seatCount: "5" }, [cabin], cabin), { errors: {}, body: { seatCount: 5 } });
});
test("cabin updates omit class and all inventory counters and unchanged fields", () => {
  assert.deepEqual(cabinValues({ ...cabinInput, price: "2500" }, [cabin], cabin), { errors: {}, body: { price: 2500 } });
  assert.ok(cabinValues(cabinInput, [cabin], cabin).errors.form);
});
test("eligibility follows effective backend status and ownership, including deactivated provider management", () => {
  const owner = { _id: "assigned", status: "active" };
  assert.equal(canManageFlight(flight, owner), true);
  assert.equal(canManageFlight(flight, { ...owner, status: "deactivated" }), true);
  for (const status of ["Departed", "Cancelled"]) assert.equal(canManageFlight({ ...flight, status }, owner), false);
  assert.equal(canManageFlight(flight, { _id: "foreign" }), false);
  // Do not project lifecycle independently when stale data has a past timestamp.
  assert.equal(canManageFlight({ ...flight, departureTime: "2000-01-01T00:00Z" }, owner), true);
});
test("pagination URLs preserve the exact status and page", () => assert.equal(managementRoutes.list(2, "Cancelled"), "/moderator/airline/flights?status=Cancelled&page=2"));
