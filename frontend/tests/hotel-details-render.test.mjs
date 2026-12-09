import assert from "node:assert/strict";
import { createServer } from "node:http";
import { test } from "node:test";
import next from "next";
const id = "6afb4de84cb5e5d73beb3ff4";
const listen = (server) => new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server.address().port)));
const close = async (server) => { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)); };
const linksIn = (html) => [...html.matchAll(/<a\b[^>]*href="([^"]+)"/g)].map((m) => new URL(m[1].replaceAll("&amp;", "&"), "http://localhost"));
test("hotel details production SSR (isolated HTTP responses, no database)", async (t) => {
  let mode = "normal"; const requests = [];
  const backend = createServer((req, res) => {
    const url = new URL(req.url, "http://localhost"); requests.push(url);
    res.setHeader("Content-Type", "application/json");
    if (req.method !== "GET") { res.writeHead(405).end("{}"); return; }
    if (mode === "missing" || mode === "profile-error" || (mode === "section-errors" && url.pathname !== `/api/hotels/${id}`) || (mode === "room-error" && url.pathname.endsWith("/rooms/available")) || (mode === "review-error" && url.pathname.endsWith("/reviews"))) {
      res.writeHead(mode === "missing" ? 404 : 503).end(JSON.stringify({ code: "TEST_FAILURE", message: "Test service unavailable" })); return;
    }
    const hotel = { _id: id, name: "Details fixture", description: "A riverside stay.", address: "Test address", cityId: "cairo", countryCode: "EG", currency: "EGP", status: "active", starClass: 3, photos: [], amenities: ["WiFi"], averageRating: null, ratingCount: 0, policy: { checkInTime: "14:00", checkOutTime: "12:00", cancellationTiers: [{ daysBefore: 7, refundPercentage: 100 }] } };
    if (url.pathname.endsWith("/rooms/available")) res.end(JSON.stringify(Array.from({ length: mode === "empty-rooms" ? 0 : 12 }, (_, i) => ({ roomId: String(i), roomNumber: `T${i}`, type: "Double", beds: 1, maxOccupancy: 2, pricePerNight: 1500, nights: 2, totalPrice: 3000 }))));
    else if (url.pathname.endsWith("/reviews")) {
      const page = Number(url.searchParams.get("page") || 1), populated = mode === "populated";
      res.end(JSON.stringify({ averageRating: null, ratingCount: 0, items: populated ? [{ id: "review", author: { name: "Deleted user" }, rating: 4, comment: "Good stay", createdAt: "2026-11-01", reply: { body: "Thank you" } }] : [], meta: { page, pageSize: 10, totalItems: populated ? 12 : 0, totalPages: populated ? 2 : 0 } }));
    } else res.end(JSON.stringify(hotel));
  });
  process.env.API_URL = `http://127.0.0.1:${await listen(backend)}`;
  const app = next({ dev: false, dir: process.cwd() }); let frontend;
  try {
    await app.prepare(); frontend = createServer(app.getRequestHandler()); const port = await listen(frontend);
    const render = async (path = id, query = "") => {
      const response = await fetch(`http://127.0.0.1:${port}/hotels/${path}${query}`);
      return (await response.text()).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "").replace(/<!--[\s\S]*?-->/g, "").replaceAll("\u00a0", " ");
    };
    const dates = "?checkInDate=2027-01-15&checkOutDate=2027-01-17&rooms=2";
    await t.test("direct no-date access, metadata, profile, policies and missing-media/review fallbacks", async () => {
      const html = await render(); for (const value of ["Details fixture", "A riverside stay.", "Cairo", "Egypt", "No photos available", "No reviews yet", "Choose your stay dates", "14:00", "100% refund"]) assert.ok(html.includes(value), value);
      assert.ok(!requests.some((url) => url.pathname.endsWith("/rooms/available")));
      assert.match(html, /<title>Details fixture[^<]*<\/title>/);
      assert.match(html, /name="description" content="Details fixture: view rooms, guest reviews, amenities and stay policies\."/);
      const canonical = html.match(/rel="canonical" href="([^"]+)"/);
      assert.ok(canonical);
      const canonicalUrl = new URL(canonical[1], "http://localhost");
      assert.equal(canonicalUrl.pathname, `/hotels/${id}`);
      assert.equal(canonicalUrl.search, "");
      assert.ok(html.includes('aria-label="Save to favourites"'));
    });
    await t.test("room quotes, ten-row pagination and the unchanged booking contract", async () => {
      const html = await render(id, dates);
      assert.equal((html.match(/Double · Room/g) ?? []).length, 10);
      assert.ok(html.includes("EGP 1,500.00") && html.includes("EGP 3,000.00"));
      assert.ok(html.includes(`/hotels/${id}/book?checkIn=2027-01-15&amp;checkOut=2027-01-17&amp;rooms=2`));
      assert.ok(html.includes("roomPage=2"));
      const availability = requests.findLast((url) => url.pathname.endsWith("/rooms/available"));
      assert.deepEqual(Object.fromEntries(availability.searchParams), { checkInDate: "2027-01-15", checkOutDate: "2027-01-17" });
      const roomPage = linksIn(html).find((url) => url.searchParams.get("roomPage") === "2");
      assert.deepEqual(Object.fromEntries(roomPage.searchParams), { checkInDate: "2027-01-15", checkOutDate: "2027-01-17", rooms: "2", page: "1", roomPage: "2" });
      const second = await render(id, roomPage.search);
      assert.equal((second.match(/Double · Room/g) ?? []).length, 2);
      assert.ok(second.includes("Double · Room T10") && second.includes("Double · Room T11"));
    });
    await t.test("invalid and repeated dates block availability but preserve profile", async () => {
      const count = requests.filter((url) => url.pathname.endsWith("/rooms/available")).length;
      for (const [query, message] of [
        ["?checkInDate=2027-02-29&checkOutDate=2027-03-02", "Enter a valid check-in date."],
        [dates + "&checkInDate=2027-01-16", "Use this parameter only once."],
      ]) {
        const html = await render(id, query);
        assert.ok(html.includes(message) && html.includes("Details fixture"));
        assert.ok(!html.includes("Choose rooms and guests"));
      }
      assert.equal(requests.filter((url) => url.pathname.endsWith("/rooms/available")).length, count);
    });
    await t.test("review pagination preserves stay and room-page state", async () => {
      mode = "populated"; const html = await render(id, dates + "&roomPage=2");
      assert.ok(html.includes("Deleted user") && html.includes("Hotel response"));
      const reviewPage = linksIn(html).find((url) => url.searchParams.get("page") === "2" && url.searchParams.get("roomPage") === "2");
      assert.deepEqual(Object.fromEntries(reviewPage.searchParams), { checkInDate: "2027-01-15", checkOutDate: "2027-01-17", rooms: "2", roomPage: "2", page: "2" });
      await render(id, reviewPage.search);
      assert.equal(requests.findLast((url) => url.pathname.endsWith("/reviews")).searchParams.get("page"), "2");
    });
    await t.test("independent API failures expose recovery without losing the profile", async () => {
      mode = "section-errors"; const html = await render(id, dates + "&roomPage=2&page=2"); assert.ok(html.includes("Details fixture") && html.includes("Retry availability") && html.includes("Retry reviews"));
      const retries = linksIn(html).filter((url) => url.pathname === `/hotels/${id}`);
      assert.equal(retries.length, 2);
      for (const url of retries) assert.deepEqual(Object.fromEntries(url.searchParams), { checkInDate: "2027-01-15", checkOutDate: "2027-01-17", rooms: "2", roomPage: "2", page: "2" });
      mode = "normal"; const recovered = await render(id, retries[0].search);
      assert.ok(recovered.includes("Double · Room T10") && recovered.includes("No reviews yet"));
      mode = "room-error"; const roomFailed = await render(id, dates);
      assert.ok(roomFailed.includes("Retry availability") && roomFailed.includes("No reviews yet") && !roomFailed.includes("Retry reviews"));
      mode = "review-error"; const reviewFailed = await render(id, dates);
      assert.ok(reviewFailed.includes("Retry reviews") && reviewFailed.includes("Double · Room T0") && !reviewFailed.includes("Retry availability"));
      mode = "profile-error"; assert.ok((await render()).includes("Test service unavailable"));
    });
    await t.test("empty availability shows no booking action", async () => {
      mode = "empty-rooms"; const html = await render(id, dates);
      assert.ok(html.includes("No rooms available")); assert.ok(!html.includes("Choose rooms and guests"));
    });
    await t.test("invalid and missing IDs render not found", async () => {
      const count = requests.length; assert.ok((await render("invalid")).includes("Hotel not found")); assert.equal(requests.length, count);
      mode = "missing"; const missing = await render(); assert.ok(missing.includes("Hotel not found") || missing.includes('name="robots" content="noindex"'));
    });
  } finally { if (frontend) await close(frontend); await app.close(); await close(backend); }
});
