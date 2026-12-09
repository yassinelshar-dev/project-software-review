import assert from "node:assert/strict";
import { test } from "node:test";
import { parseStay } from "../src/lib/hotel-details/query.ts";
const valid = { checkInDate: "2027-01-15", checkOutDate: "2027-01-17" };
const parse = (params) => parseStay(params, "2026-11-28");
test("direct access needs no dates and defaults to one requested room", () => {
  const state = parse({}); assert.equal(state.hasDates, false); assert.equal(state.rooms, 1); assert.deepEqual(state.errors, {});
});
test("valid dates and independent pagination survive parsing", () => {
  const state = parse({ ...valid, rooms: "2", page: "3", roomPage: "2" });
  assert.equal(state.validStay, true); assert.equal(state.page, 3); assert.equal(state.roomPage, 2); assert.equal(state.query.rooms, 2);
});
test("invalid, partial, past, reversed and repeated dates cannot request availability", () => {
  for (const params of [{ checkInDate: valid.checkInDate }, { ...valid, checkInDate: "2027-02-29" }, { ...valid, checkInDate: "2026-11-27" }, { ...valid, checkOutDate: valid.checkInDate }, { ...valid, checkInDate: [valid.checkInDate, "2027-01-16"] }]) assert.equal(parse(params).validStay, false);
});
test("bad counts and pages have field errors; invalid review page does not block valid availability", () => {
  for (const key of ["rooms", "page", "roomPage"]) for (const value of ["0", "1.5", "NaN", "9007199254740992", ["1", "2"]]) assert.ok(parse({ ...valid, [key]: value }).errors[key]);
  assert.equal(parse({ ...valid, page: "bad" }).validStay, true);
});
