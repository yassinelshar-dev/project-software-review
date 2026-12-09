import assert from "node:assert/strict";
import { test } from "node:test";
import { cabinBookingIssue, detailContext, flightBookingIssue, flightInstant, isFlightId } from "../src/lib/flights/details.ts";

const future = "2099-01-15T20:30:00Z";
const now = Date.parse("2026-12-05T10:00:00Z");
const flight = { status: "Scheduled", departureTime: future, airline: { currency: "EGP" } };

test("validates ObjectIds before making public detail requests", () => {
  assert.ok(isFlightId("6af6352590d9abe3123922b7"));
  for (const id of ["bad", "../api/auth/me", "a".repeat(25), "g".repeat(24)]) assert.equal(isFlightId(id), false);
});

test("only offset-qualified instants are accepted; local strings are not instants", () => {
  assert.equal(flightInstant(future), Date.parse(future));
  assert.equal(flightInstant("2099-01-15T22:30:00+02:00"), Date.parse(future));
  for (const value of ["2099-01-15T20:30:00", "2099-01-15", "invalidZ"]) assert.ok(Number.isNaN(flightInstant(value)));
});

test("Scheduled future flights alone are eligible, including exact departure boundary", () => {
  assert.equal(flightBookingIssue(flight, now), null);
  for (const status of ["Cancelled", "Departed", "Unknown"]) assert.ok(flightBookingIssue({ ...flight, status }, now));
  assert.match(flightBookingIssue(flight, Date.parse(future)), /departed/);
  assert.match(flightBookingIssue({ ...flight, departureTime: "2020-01-01T00:00:00Z" }, now), /departed/);
  assert.ok(flightBookingIssue({ ...flight, departureTime: "2099-01-15T20:30:00" }, now));
  assert.ok(flightBookingIssue({ ...flight, airline: { currency: "USD" } }, now));
});

test("uses backend remaining seats and supported fares, without inferring availability", () => {
  const cabin = { cabinClass: "Economy", price: 1234.125, seatsRemaining: 1 };
  assert.equal(cabinBookingIssue(cabin), null);
  assert.equal(cabinBookingIssue({ ...cabin, seatsRemaining: 0 }), "Sold out");
  for (const seatsRemaining of [undefined, -1, NaN, 1.5]) assert.ok(cabinBookingIssue({ ...cabin, seatsRemaining }));
  for (const price of [-1, NaN, Infinity]) assert.ok(cabinBookingIssue({ ...cabin, price }));
  assert.ok(cabinBookingIssue({ ...cabin, cabinClass: "Invented" }));
});

test("one-way preferences default safely and respect the existing nine-traveller booking limit", () => {
  assert.deepEqual(detailContext({}).errors, {});
  assert.equal(detailContext({}).passengers, "1");
  assert.equal(detailContext({ cabin: "Business", passengers: "9" }).cabin, "Business");
  for (const passengers of ["0", "10", "1.5", "01", "NaN", "", ["1", "2"]]) assert.ok(detailContext({ passengers }).errors.passengers);
  assert.ok(detailContext({ cabin: ["Economy", "Business"] }).errors.cabin);
  assert.ok(detailContext({ cabin: "Invented" }).errors.cabin);
});

test("any round-trip indicator prevents silent one-way continuation", () => {
  for (const params of [{ returnId: "" }, { returnId: "malformed" }, { outboundId: "123" }, { returnDate: "2099-01-17" }, { tripType: "round-trip" }, { returnId: ["a", "b"] }, { returnTo: "/flights?tripType=round-trip&adults=2" }, { returnTo: "/flights?tripType=one-way&tripType=round-trip" }, { returnTo: "/flights?returnDate=2099-01-17" }]) {
    assert.equal(detailContext(params).roundTrip, true);
  }
  assert.ok(detailContext({ tripType: "unexpected" }).errors.tripType);
});

test("only same-site flight search return links are accepted; criteria survive unchanged", () => {
  const returnTo = "/flights?departureAirport=CAI&arrivalAirport=DXB&adults=2&children=1&infants=1&page=2";
  assert.equal(detailContext({ returnTo }).searchHref, returnTo);
  for (const value of ["https://evil.example/flights", "//evil.example/flights", "/\\evil.example/flights", "/flights/123/book", "/account", "/flights/../account"]) assert.equal(detailContext({ returnTo: value }).searchHref, "/flights");
});
