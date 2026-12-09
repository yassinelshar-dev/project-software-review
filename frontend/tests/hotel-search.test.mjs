import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseHotelSearch } from "../src/lib/hotels/search.ts";

const reference = JSON.parse(readFileSync(new URL("../src/app/itineraries/(mine)/_components/reference-data.json", import.meta.url), "utf8"));
const destinations = { countries: reference.Countries, cities: reference.Cities };
const valid = { cityId: "cairo", checkInDate: "2027-01-15", checkOutDate: "2027-01-17", guests: "2" };
const parse = (params) => parseHotelSearch(params, destinations, "2026-11-28");

test("initial page has no validation errors or API query", () => {
  const result = parse({});
  assert.equal(result.attempted, false);
  assert.equal(result.query, null);
  assert.deepEqual(result.errors, {});
});

test("city and country searches use backend defaults and only supported API parameters", () => {
  const result = parse({ ...valid, tracking: "ignored" });
  assert.equal(result.query.rooms, 1);
  assert.equal(result.query.page, 1);
  assert.equal(result.query.currency, "EGP");
  assert.equal(result.query.sortBy, "price");
  assert.equal("tracking" in result.query, false);
  assert.equal(parse({ ...valid, cityId: "", countryCode: "EG" }).query.countryCode, "EG");
});

test("rejects absent, unofficial and mismatched destinations", () => {
  for (const destination of [{ cityId: "" }, { cityId: "invented" }, { countryCode: "ZZ" }, { countryCode: "AE" }]) {
    const result = parse({ ...valid, ...destination });
    assert.equal(result.query, null);
    assert.ok(result.errors.cityId || result.errors.countryCode);
  }
});

test("rejects repeated parameters without silently accepting one value", () => {
  for (const key of ["cityId", "guests", "sortBy", "page", "currency"]) {
    const result = parse({ ...valid, [key]: [valid[key] ?? "1", "2"] });
    assert.equal(result.query, null);
    assert.match(result.errors[key], /only once/);
  }
});

test("uses UTC today, validates real calendar dates and requires a positive stay", () => {
  assert.ok(parse({ ...valid, checkInDate: "2026-11-28" }).query);
  for (const dates of [
    { checkInDate: "2026-11-27" },
    { checkInDate: "2027-02-29" },
    { checkOutDate: "2027-01-15" },
    { checkOutDate: "2027-01-14" },
    { checkOutDate: "2027-13-01" },
    { checkInDate: "" },
  ]) assert.equal(parse({ ...valid, ...dates }).query, null);
});

test("rejects zero, fractional, malformed and unsafe counts and pages", () => {
  for (const key of ["guests", "rooms", "page"]) {
    for (const value of ["0", "-1", "1.5", "NaN", "Infinity", "0x10", "9007199254740992", ""]) {
      const result = parse({ ...valid, [key]: value });
      assert.equal(result.query, null, `${key}=${value}`);
      assert.ok(result.errors[key]);
    }
  }
  assert.equal(parse({ ...valid, page: "9007199254740991" }).query, null);
});

test("preserves inclusive zero/fractional price filters without calculating or rounding a price", () => {
  const result = parse({ ...valid, minPrice: "0", maxPrice: "1000.125", minRating: "2.5", sortBy: "rating", sortOrder: "desc", page: "2" });
  assert.deepEqual(result.query, {
    cityId: "cairo", checkInDate: "2027-01-15", checkOutDate: "2027-01-17", guests: 2, rooms: 1,
    minPrice: 0, maxPrice: 1000.125, minRating: 2.5, sortBy: "rating", sortOrder: "desc", currency: "EGP", page: 2,
  });
});

test("rejects inverted prices, invalid ratings, sort enums and foreign currency", () => {
  for (const invalid of [
    { minPrice: "2000", maxPrice: "1000" }, { minPrice: "-1" }, { maxPrice: "Infinity" },
    { minRating: "0" }, { minRating: "5.1" }, { sortBy: "stars" }, { sortOrder: "up" }, { currency: "USD" },
  ]) assert.equal(parse({ ...valid, ...invalid }).query, null);
});
