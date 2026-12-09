import "./flight-test-loader.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const { default: BookFlightPage } = await import("../src/app/flights/[id]/book/page.tsx");
const { ToastProvider } = await import("../src/components/ui/toast.tsx");
const { flightBookingHref } = await import("../src/lib/flights/selection.ts");
const id = "000000000000000000000001";
const render = async (href) => {
  const url = new URL(href, "http://localhost");
  const element = await BookFlightPage({ params: Promise.resolve({ id: url.pathname.split("/")[2] }), searchParams: Promise.resolve(Object.fromEntries(url.searchParams)) });
  return renderToStaticMarkup(createElement(ToastProvider, null, element));
};

test("existing booking page and actual passenger flow accept the generated one-way handoff", async () => {
  const href = flightBookingHref({ tripType: "one-way", adults: 2, children: 1, infants: 1 }, { flightId: id, cabinClass: "Business" });
  const html = await render(href);
  assert.equal((html.match(/<fieldset/g) ?? []).length, 4);
  assert.ok(html.includes("One way") && html.includes("Business cabin"));
  assert.ok(html.includes("Review booking"));
  assert.ok(!html.includes("This booking link is not valid"));
});
test("existing booking page accepts both segments and renders forms for infants too", async () => {
  const out = { flightId: id, cabinClass: "Economy", origin: { iataCode: "CAI" }, destination: { iataCode: "DXB" }, arrivalTime: "2099-01-15T10:00:00Z" };
  const back = { ...out, flightId: "000000000000000000000002", origin: out.destination, destination: out.origin, departureTime: "2099-01-16T10:00:00Z" };
  const href = flightBookingHref({ tripType: "round-trip", adults: 1, children: 0, infants: 1 }, out, back);
  const html = await render(href);
  assert.equal((html.match(/<fieldset/g) ?? []).length, 2);
  assert.ok(html.includes("Round trip") && html.includes("Economy cabin"));
  assert.ok(html.includes("Review booking"));
});
test("legacy booking link remains accepted and invalid route values still fail closed", async () => {
  assert.equal(((await render(`/flights/${id}/book?cabin=Economy&passengers=1`)).match(/<fieldset/g) ?? []).length, 1);
  for (const href of [`/flights/${id}/book?cabin=Economy&passengers=10`, `/flights/${id}/book?passengers=1`, "/flights/invalid/book?cabin=Economy&passengers=1"]) assert.ok((await render(href)).includes("This booking link is not valid"));
});
