import assert from "node:assert/strict";
import { test } from "node:test";
import { baggageValues, cancellationValues, logoFileError, profileChanges, tierDrafts } from "../src/lib/airline-moderator.ts";

const airline = { _id: "64b000000000000000000001", name: "Synthetic Air", code: "SA", logoUrl: null, currency: "EGP", status: "active", policy: null };

test("profile PATCH contains changed supported fields only and normalizes schema whitespace/case", () => {
  assert.deepEqual(profileChanges(airline, " Synthetic Air ", "sa").body, {});
  assert.deepEqual(profileChanges(airline, " New name ", "nx", "asset-id"), { body: { name: "New name", code: "NX", logoAssetId: "asset-id" }, errors: {} });
  assert.deepEqual(Object.keys(profileChanges(airline, "New", "N").body), ["name", "code"]);
  // The actual DTO has no IATA-only regex or code length constraint.
  assert.deepEqual(profileChanges(airline, "New", "a-long-code").errors, {});
});

test("profile requires nonblank name/code and respects the 100-character name limit", () => {
  assert.ok(profileChanges(airline, " ", "SA").errors.name);
  assert.ok(profileChanges(airline, "x".repeat(101), "SA").errors.name);
  assert.ok(profileChanges(airline, "Name", " ").errors.code);
  assert.deepEqual(profileChanges(airline, "x".repeat(100), "SA").errors, {});
});

test("baggage accepts positive decimal prices and preserves maximum zero", () => {
  assert.deepEqual(baggageValues("250.125", "0"), { body: { extraBagPrice: 250.125, maxExtraBags: 0 }, errors: {} });
});

for (const price of ["", " ", "0", "-1", "NaN", "Infinity", "1e309"])
  test(`rejects invalid baggage price ${JSON.stringify(price)}`, () => assert.ok(baggageValues(price, "0").errors.extraBagPrice));
for (const count of ["", " ", "-1", "0.5", "NaN", "Infinity", "9007199254740992"])
  test(`rejects invalid bag count ${JSON.stringify(count)}`, () => assert.ok(baggageValues("1", count).errors.maxExtraBags));

test("cancellation read mapping sorts a copy and keeps zero and 100 percentages", () => {
  const policy = { cancellationTiers: [{ daysBefore: 0, refundPercentage: 0 }, { daysBefore: 7, refundPercentage: 100 }] };
  const rows = tierDrafts(policy);
  assert.deepEqual(rows, [{ daysBefore: "7", refundPercentage: "100" }, { daysBefore: "0", refundPercentage: "0" }]);
  assert.equal(policy.cancellationTiers[0].daysBefore, 0);
  const result = cancellationValues(rows);
  assert.deepEqual(result.errors, {});
  assert.deepEqual(result.body, { tiers: [{ daysBefore: 7, refundPercentage: 100 }, { daysBefore: 0, refundPercentage: 0 }] });
  assert.equal("cancellationTiers" in result.body, false);
});

test("missing/empty tiers remain empty, with no invented defaults or monotonic rule", () => {
  assert.deepEqual(tierDrafts(null), []);
  assert.deepEqual(cancellationValues([]), { body: { tiers: [] }, errors: {} });
  assert.deepEqual(cancellationValues([{ daysBefore: "7", refundPercentage: "0" }, { daysBefore: "0", refundPercentage: "100" }]).errors, {});
  assert.deepEqual(cancellationValues(Array.from({ length: 30 }, (_, i) => ({ daysBefore: String(i), refundPercentage: "20.5" }))).errors, {});
});

test("duplicate thresholds flag both rows, including equivalent numeric input", () => {
  const result = cancellationValues([{ daysBefore: "0", refundPercentage: "0" }, { daysBefore: "0.0", refundPercentage: "100" }]);
  assert.ok(result.errors["tiers.0.daysBefore"]);
  assert.ok(result.errors["tiers.1.daysBefore"]);
});
for (const days of ["", " ", "-1", "1.5", "Infinity", "9007199254740992"])
  test(`rejects invalid tier threshold ${JSON.stringify(days)}`, () => assert.ok(cancellationValues([{ daysBefore: days, refundPercentage: "0" }]).errors["tiers.0.daysBefore"]));
for (const refund of ["", " ", "-1", "100.01", "NaN", "Infinity"])
  test(`rejects invalid refund ${JSON.stringify(refund)}`, () => assert.ok(cancellationValues([{ daysBefore: "0", refundPercentage: refund }]).errors["tiers.0.refundPercentage"]));

test("logo validates JPG/PNG, size boundary and empty files", () => {
  for (const type of ["image/jpeg", "image/png"]) assert.equal(logoFileError({ type, size: 5 * 1024 * 1024 }), null);
  assert.match(logoFileError({ type: "image/png", size: 5 * 1024 * 1024 + 1 }), /5 MB/);
  assert.match(logoFileError({ type: "image/svg+xml", size: 10 }), /JPG or PNG/);
  assert.match(logoFileError({ type: "image/png", size: 0 }), /nonempty/);
});
