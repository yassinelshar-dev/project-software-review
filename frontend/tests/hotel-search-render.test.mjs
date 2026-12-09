import assert from "node:assert/strict";
import { createServer } from "node:http";
import { test } from "node:test";
import next from "next";

const listen = (server) => new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server.address().port)));
const stop = async (server) => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
};

// These are HTTP response fixtures in memory, never MongoDB records. Run after npm run build.
test("hotel search production SSR with an isolated read-only API stub", { timeout: 60000 }, async (t) => {
  let mode = "results";
  const requests = [];
  const hotelId = "000000000000000000000000";
  const backend = createServer((req, res) => {
    const url = new URL(req.url, "http://localhost");
    requests.push(url);
    res.setHeader("Content-Type", "application/json");
    if (req.method === "GET" && url.pathname === `/api/hotels/${hotelId}`) {
      res.end(JSON.stringify({ _id: hotelId, name: "Catalogue rendering hotel 1", description: "Search-to-details fixture", address: "Synthetic rendering fixture", cityId: "cairo", countryCode: "EG", currency: "EGP", starClass: 3, photos: [], amenities: [], averageRating: null, ratingCount: 0, policy: null }));
      return;
    }
    if (req.method === "GET" && url.pathname === `/api/hotels/${hotelId}/rooms/available`) {
      res.end(JSON.stringify([{ roomId: "fixture-room", roomNumber: "T102", type: "Double", beds: 1, maxOccupancy: 2, pricePerNight: 1500, nights: 2, totalPrice: 3000 }]));
      return;
    }
    if (req.method === "GET" && url.pathname === `/api/hotels/${hotelId}/reviews`) {
      res.end(JSON.stringify({ items: [], meta: { page: 1, pageSize: 10, totalItems: 0, totalPages: 0 } }));
      return;
    }
    if (req.method !== "GET" || url.pathname !== "/api/hotels/search") {
      res.writeHead(404).end(JSON.stringify({ message: "Only public hotel search is available in this test." }));
      return;
    }
    if (mode === "error" || mode === "validation") {
      res.writeHead(mode === "error" ? 503 : 400).end(JSON.stringify({
        code: mode === "error" ? "SERVICE_UNAVAILABLE" : "VALIDATION_FAILED",
        message: mode === "error" ? "Search is temporarily unavailable." : "Stay dates could not be accepted.",
        details: mode === "validation" ? [{ field: "checkInDate", messages: ["Choose another check-in date."] }] : [],
      }));
      return;
    }
    const page = Number(url.searchParams.get("page") || 1);
    const totalItems = mode === "empty" ? 0 : 12;
    const items = Array.from({ length: totalItems }, (_, i) => ({
      _id: `0000000000000000000000${String(i).padStart(2, "0")}`,
      name: `Catalogue rendering hotel ${i + 1}`,
      address: "Synthetic rendering fixture",
      cityId: "cairo", countryCode: "EG", currency: "EGP", description: "",
      photos: [], amenities: ["WiFi"], starClass: 3, averageRating: 4.5, ratingCount: 3,
      pricePerNight: 1000.125, availableRoomCount: 2, nights: 2,
      cheapestQualifyingRoomStayPrice: 2000.25,
    })).slice((page - 1) * 10, page * 10);
    res.end(JSON.stringify({ items, meta: { page, pageSize: 10, totalItems, totalPages: Math.ceil(totalItems / 10) } }));
  });
  const backendPort = await listen(backend);
  // Explicit non-secret test URL; this test never queries the shared database or accesses credential files.
  process.env.API_URL = `http://127.0.0.1:${backendPort}`;
  const app = next({ dev: false, dir: process.cwd() });
  let frontend;
  try {
    await app.prepare();
    frontend = createServer(app.getRequestHandler());
    const port = await listen(frontend);
    const params = new URLSearchParams({ cityId: "cairo", countryCode: "EG", checkInDate: "2027-01-15", checkOutDate: "2027-01-17", guests: "3", rooms: "2", minPrice: "0", maxPrice: "1500", minRating: "2.5", sortBy: "rating", sortOrder: "desc" });
    const render = async (query = params) => {
      const res = await fetch(`http://127.0.0.1:${port}/hotels?${query}`);
      assert.equal(res.status, 200);
      const html = await res.text();
      // Assert rendered HTML, excluding serialized React payloads and scripts.
      return html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "").replace(/<!--[\s\S]*?-->/g, "").replaceAll("\u00a0", " ");
    };

    await t.test("renders ten cards, backend prices and complete pagination/booking URLs", async () => {
      const html = await render();
      assert.equal((html.match(/<h3\b[^>]*>Catalogue rendering hotel /g) ?? []).length, 10);
      assert.ok(html.includes("EGP 1,000.13"));
      assert.ok(html.includes("EGP 2,000.25"));
      assert.ok(html.includes("3-star classification") && html.includes("4.5 / 5 guest rating"));
      const links = [...html.matchAll(/<a\b[^>]*href="([^"]+)"/g)].map((m) => m[1].replaceAll("&amp;", "&"));
      const pageTwo = new URL(links.find((href) => href.startsWith("/hotels?") && href.includes("page=2")), "http://localhost");
      for (const [key, value] of params) assert.equal(pageTwo.searchParams.get(key), value, key);
      assert.ok(links.includes("/hotels/000000000000000000000000/book?checkIn=2027-01-15&checkOut=2027-01-17&rooms=2"));
      const details = links.filter((href) => /^\/hotels\/[a-f\d]{24}\?/.test(href));
      assert.equal(details.length, 10);
      assert.equal(details[0].split("?")[0], "/hotels/000000000000000000000000");
      for (const href of details) {
        const url = new URL(href, "http://localhost");
        assert.deepEqual(Object.fromEntries(url.searchParams), {
          checkInDate: "2027-01-15", checkOutDate: "2027-01-17", rooms: "2",
        });
      }
      assert.ok(!html.includes("Details (coming soon)"));
      assert.equal((html.match(/>Details<\/a>/g) ?? []).length, 10);
      assert.equal(requests.at(-1).searchParams.get("currency"), "EGP");
    });
    await t.test("renders the second page without losing criteria", async () => {
      const html = await render(new URLSearchParams({ ...Object.fromEntries(params), page: "2" }));
      assert.equal((html.match(/<h3\b[^>]*>Catalogue rendering hotel /g) ?? []).length, 2);
      assert.ok(html.includes("Catalogue rendering hotel 11"));
      assert.equal(requests.at(-1).searchParams.get("page"), "2");
      assert.ok(html.includes("/hotels/000000000000000000000010?checkInDate=2027-01-15&amp;checkOutDate=2027-01-17&amp;rooms=2"));
    });
    await t.test("follows the rendered details link through availability to the existing booking URL", async () => {
      const html = await render();
      const href = html.match(new RegExp(`href="(/hotels/${hotelId}\\?[^"]+)"`))[1].replaceAll("&amp;", "&");
      const response = await fetch(`http://127.0.0.1:${port}${href}`);
      assert.equal(response.status, 200);
      const detail = (await response.text()).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "").replace(/<!--[\s\S]*?-->/g, "");
      assert.ok(detail.includes("Search-to-details fixture") && detail.includes("Double · Room T102"));
      const availability = requests.findLast((url) => url.pathname.endsWith("/rooms/available"));
      assert.deepEqual(Object.fromEntries(availability.searchParams), { checkInDate: "2027-01-15", checkOutDate: "2027-01-17" });
      assert.ok(detail.includes(`/hotels/${hotelId}/book?checkIn=2027-01-15&amp;checkOut=2027-01-17&amp;rooms=2`));
    });
    await t.test("does not send malformed or repeated URL input to the backend", async () => {
      const count = requests.length;
      const repeated = new URLSearchParams(params);
      repeated.append("cityId", "dubai");
      assert.ok((await render(repeated)).includes("Use this search parameter only once."));
      assert.equal(requests.length, count);
    });
    await t.test("renders backend validation messages inline", async () => {
      mode = "validation";
      const html = await render();
      assert.ok(html.includes("Choose another check-in date."));
      assert.ok(html.includes('aria-invalid="true"'));
      assert.ok(html.includes("Stay dates could not be accepted."));
    });
    await t.test("renders an API failure with a filter-preserving retry", async () => {
      mode = "error";
      const html = await render();
      assert.ok(html.includes("Could not load hotels"));
      assert.ok(html.includes("Search is temporarily unavailable."));
      assert.ok(html.includes("Try search again"));
      assert.ok(html.includes("maxPrice=1500&amp;minRating=2.5"));
    });
    await t.test("renders an empty search without inventing availability", async () => {
      mode = "empty";
      const html = await render();
      assert.ok(html.includes("No hotels found"));
      assert.equal((html.match(/<h3\b[^>]*>Catalogue rendering hotel /g) ?? []).length, 0);
    });
  } finally {
    if (frontend) await stop(frontend);
    await app.close();
    await stop(backend);
  }
});
