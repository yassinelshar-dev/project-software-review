import assert from "node:assert/strict";
import { createServer } from "node:http";
import { test } from "node:test";
import next from "next";

const listen = (server) => new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server.address().port)));
const stop = async (server) => { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)); };
const airport = (code) => code === "CAI"
  ? { iataCode: "CAI", name: "Cairo International Airport", cityId: "cairo", countryCode: "EG", timeZone: "Africa/Cairo" }
  : { iataCode: "DXB", name: "Dubai International Airport", cityId: "dubai", countryCode: "AE", timeZone: "Asia/Dubai" };
const id = (n) => n.toString(16).padStart(24, "0");
const option = (n, returning) => ({
  flightId: id(n + (returning ? 100 : 0)), cabinId: id(n + (returning ? 300 : 200)),
  flightNumber: `${returning ? "BACK" : "OUT"}${n}`, airline: { _id: id(500), name: "Rendering Airline", code: "RA", currency: "EGP" },
  origin: airport(returning ? "DXB" : "CAI"), destination: airport(returning ? "CAI" : "DXB"),
  departureTime: returning ? "2099-01-16T10:00:00Z" : "2099-01-15T06:00:00Z",
  arrivalTime: returning ? "2099-01-16T14:00:00Z" : "2099-01-15T10:00:00Z",
  // Deliberately untrustworthy offset-free display strings: the UI must format the UTC timestamps.
  departureLocal: "2099-01-15T01:11:00", arrivalLocal: "2099-01-15T02:22:00", durationMinutes: 240,
  cabinClass: n === 2 ? "Business" : "Economy", seatsRemaining: 7,
  price: 1000.125, totalPrice: 3456.78, currency: "EGP", freeBaggage: 1, maxBagWeightKg: 23,
});

// In-memory HTTP responses only. Nothing connects to MongoDB or creates bookings/holds/payments.
test("flight search production SSR and optional browser interaction with an isolated API stub", { timeout: 60000 }, async (t) => {
  let mode = "results";
  const requests = [];
  const backend = createServer((req, res) => {
    const url = new URL(req.url, "http://localhost");
    requests.push({ method: req.method, url });
    res.setHeader("Content-Type", "application/json");
    if (req.method !== "GET" || url.pathname !== "/api/flights/search") {
      res.writeHead(404).end(JSON.stringify({ message: "Only public flight search is available in this stub." }));
      return;
    }
    if (mode === "error" || mode === "validation") {
      res.writeHead(mode === "error" ? 503 : 400).end(JSON.stringify({ code: "VALIDATION_FAILED", message: "Flight search could not be completed.", details: mode === "validation" ? [{ field: "departureDate", messages: ["Choose another departure date."] }] : [] }));
      return;
    }
    const page = Number(url.searchParams.get("page") || 1);
    const leg = (returning) => {
      const totalItems = mode === "empty" ? 0 : returning ? 12 : 11;
      const items = Array.from({ length: totalItems }, (_, i) => option(i + 1, returning));
      if (returning && mode === "chronology") {
        items[0].departureTime = "2099-01-15T10:00:00Z";
        items[2].departureTime = "2099-01-15T09:59:00Z";
      }
      return { items: items.slice((page - 1) * 10, page * 10), meta: { page, pageSize: 10, totalItems, totalPages: Math.ceil(totalItems / 10) } };
    };
    const tripType = url.searchParams.get("tripType");
    res.end(JSON.stringify({ tripType, passengers: { adults: 2, children: 1, infants: 1, seatsRequired: 3 }, outbound: leg(false), ...(tripType === "round-trip" ? { return: leg(true) } : {}) }));
  });
  const backendPort = await listen(backend);
  process.env.API_URL = `http://127.0.0.1:${backendPort}`;
  const app = next({ dev: false, dir: process.cwd() });
  let frontend;
  try {
    await app.prepare();
    frontend = createServer((req, res) => {
      // Keep optional browser tests completely isolated from the real backend and auth sessions.
      if (req.url.startsWith("/api/")) { res.writeHead(401, { "Content-Type": "application/json" }).end('{"message":"Guest test session"}'); return; }
      return app.getRequestHandler()(req, res);
    });
    const port = await listen(frontend);
    const base = `http://127.0.0.1:${port}`;
    const params = new URLSearchParams({ departureAirport: "CAI", arrivalAirport: "DXB", departureDate: "2099-01-15", adults: "2", children: "1", infants: "1", minPrice: "0", maxPrice: "1500.125", sortBy: "duration", sortOrder: "desc" });
    const round = new URLSearchParams({ ...Object.fromEntries(params), tripType: "round-trip", returnDate: "2099-01-16" });
    const render = async (query = params) => {
      const response = await fetch(`${base}/flights?${query}`);
      assert.equal(response.status, 200);
      return (await response.text()).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "").replace(/<!--[\s\S]*?-->/g, "").replaceAll("\u00a0", " ");
    };
    const links = (html) => [...html.matchAll(/<a\b[^>]*href="([^"]+)"/g)].map((m) => m[1].replaceAll("&amp;", "&"));
    await t.test("initial page renders official options and metadata without an API search", async () => {
      const html = await render(new URLSearchParams());
      assert.ok(html.includes("Find your next flight"));
      assert.ok(html.includes("Cairo International Airport (CAI) - Cairo, Egypt"));
      assert.ok(html.includes("Search flights | TravelPlanner"));
      assert.equal(requests.length, 0);
    });
    await t.test("renders ten options with backend fares, party quotes, baggage and airport-local times", async () => {
      const html = await render();
      assert.equal((html.match(/<h3\b[^>]*>Rendering Airline - OUT/g) ?? []).length, 10);
      for (const text of ["EGP 1,000.13", "EGP 3,456.78", "Party total for this leg", "7 seats remaining", "23 kg", "Africa/Cairo", "08:00", "14:00"]) assert.ok(html.includes(text), text);
      assert.ok(!html.includes("01:11"));
      assert.ok(links(html).includes(`/flights/${id(1)}/book?cabin=Economy&passengers=4`));
      assert.ok(!links(html).includes(`/flights/${id(1)}`));
      assert.equal(requests.at(-1).url.searchParams.get("currency"), "EGP");
      assert.equal(requests.at(-1).url.searchParams.has("returnDate"), false);
    });
    await t.test("price/sort/passenger criteria are preserved in pagination", async () => {
      const html = await render();
      const pageTwo = new URL(links(html).find((href) => href.startsWith("/flights?") && href.includes("page=2")), base);
      for (const [key, value] of params) assert.equal(pageTwo.searchParams.get(key), value, key);
      const second = await render(pageTwo.searchParams);
      assert.equal((second.match(/<h3\b[^>]*>Rendering Airline - OUT/g) ?? []).length, 1);
      assert.ok(second.includes("OUT11"));
    });
    await t.test("round-trip SSR clearly separates legs and disables booking until selection", async () => {
      const html = await render(round);
      assert.ok(html.includes("Outbound flights (11 options)") && html.includes("Return flights (12 options)"));
      assert.ok(html.includes("Choose both flights"));
      assert.ok(html.includes("Select an outbound flight first."));
      assert.equal(links(html).filter((href) => href.includes("/book?")).length, 0);
      assert.equal(requests.at(-1).url.searchParams.get("returnDate"), "2099-01-16");
      assert.equal(requests.at(-1).url.searchParams.has("returnPage"), false);
    });
    await t.test("invalid and repeated URL parameters never reach the API", async () => {
      const count = requests.length;
      for (const change of [{ arrivalAirport: "CAI" }, { departureDate: "" }, { infants: "3" }, { page: "0" }, { cabinClass: "Invalid" }, { minPrice: "2000" }]) {
        assert.ok((await render(new URLSearchParams({ ...Object.fromEntries(params), ...change }))).includes("Check your search"));
      }
      const repeated = new URLSearchParams(params); repeated.append("adults", "3");
      assert.ok((await render(repeated)).includes("Use this search parameter only once."));
      assert.equal(requests.length, count);
    });
    await t.test("backend field validation is shown inline", async () => {
      mode = "validation";
      const html = await render();
      assert.ok(html.includes("Choose another departure date.") && html.includes('aria-invalid="true"'));
    });
    await t.test("API error provides a criteria-preserving retry", async () => {
      mode = "error";
      const html = await render();
      assert.ok(html.includes("Could not load flights") && html.includes("Try search again"));
      const retry = new URL(links(html).find((href) => href.includes("maxPrice=1500.125")), base);
      for (const [key, value] of params) assert.equal(retry.searchParams.get(key), value, key);
    });
    await t.test("empty and out-of-range pages offer recovery without invented options", async () => {
      mode = "empty";
      assert.ok((await render()).includes("No flights found"));
      mode = "results";
      const html = await render(new URLSearchParams({ ...Object.fromEntries(round), page: "3" }));
      assert.ok(html.includes("No flights on this page") && html.includes("First page"));
    });
    await t.test("guest booking redirect preserves both legs, cabin and total travellers", async () => {
      const bookingPath = `/flights/${id(1)}/book?cabin=Economy&passengers=4&returnId=${id(101)}`;
      const response = await fetch(base + bookingPath, { redirect: "manual" });
      assert.equal(response.status, 307);
      const location = new URL(response.headers.get("location"), base);
      // The shared proxy sends guests to session refresh before the login fallback.
      assert.equal(location.pathname, "/session/refresh");
      assert.equal(location.searchParams.get("returnTo"), bookingPath);
    });
    await t.test("optional headless browser: selection, pagination, reset, form and responsive layout", { skip: !process.env.FLIGHT_BROWSER_MODULE }, async () => {
      const { chromium } = await import(process.env.FLIGHT_BROWSER_MODULE);
      const browser = await chromium.launch({ headless: true, ...(process.env.FLIGHT_BROWSER_CHANNEL ? { channel: process.env.FLIGHT_BROWSER_CHANNEL } : {}) });
      try {
        const page = await browser.newPage();
        const errors = []; page.on("pageerror", (e) => errors.push(e.message));
        mode = "chronology";
        await page.goto(`${base}/flights?${round}`);
        const outbound = page.getByRole("region", { name: "Outbound flights", exact: true });
        const returning = page.getByRole("region", { name: "Return flights", exact: true });
        await outbound.getByRole("button", { name: "Select outbound", exact: true }).first().click();
        assert.ok(await returning.getByRole("button", { name: "Select return", exact: true }).nth(0).isDisabled());
        assert.ok(await returning.getByRole("button", { name: "Select return", exact: true }).nth(1).isDisabled());
        assert.ok(await returning.getByRole("button", { name: "Select return", exact: true }).nth(2).isDisabled());
        await returning.getByRole("button", { name: "Select return", exact: true }).nth(3).click();
        const booking = page.getByRole("link", { name: "Continue to booking", exact: true });
        assert.equal(await booking.getAttribute("href"), `/flights/${id(1)}/book?cabin=Economy&passengers=4&returnId=${id(104)}`);
        await page.getByRole("link", { name: "Page 2", exact: true }).click();
        await page.waitForURL(/page=2/);
        assert.ok(await booking.isVisible());
        assert.equal(await booking.getAttribute("href"), `/flights/${id(1)}/book?cabin=Economy&passengers=4&returnId=${id(104)}`);
        await page.getByRole("region", { name: "Return flights", exact: true }).getByRole("button", { name: "Select return", exact: true }).last().click();
        assert.equal(await booking.getAttribute("href"), `/flights/${id(1)}/book?cabin=Economy&passengers=4&returnId=${id(112)}`);
        await page.getByRole("link", { name: "Page 1", exact: true }).click();
        await page.waitForURL(/page=1/);
        await outbound.getByRole("button", { name: "Select outbound", exact: true }).first().click(); // Business: resets incompatible return.
        assert.equal(await page.getByRole("button", { name: "Choose both flights", exact: true }).count(), 1);
        await page.getByRole("button", { name: "Clear selections", exact: true }).click();
        assert.ok(await returning.getByRole("button", { name: "Select return", exact: true }).last().isDisabled());
        for (const width of [375, 768, 1280]) {
          await page.setViewportSize({ width, height: 900 });
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `overflow at ${width}`);
          if (process.env.FLIGHT_TEST_SCREENSHOTS) {
            await page.evaluate(() => window.scrollTo(0, 0));
            await page.screenshot({ path: `${process.env.FLIGHT_TEST_SCREENSHOTS}/flight-search-${width}.png` });
            await outbound.locator("section").first().screenshot({ path: `${process.env.FLIGHT_TEST_SCREENSHOTS}/flight-card-${width}.png` });
          }
        }
        await page.getByLabel("Trip type").selectOption("one-way");
        assert.ok(await page.getByLabel("Return date").isDisabled());
        await page.getByRole("button", { name: "Search flights", exact: true }).click();
        await page.waitForURL((url) => !url.searchParams.has("returnDate") && url.searchParams.get("tripType") === "one-way");
        assert.equal(new URL(page.url()).searchParams.has("page"), false);
        assert.ok(await page.getByRole("link", { name: "Continue to booking", exact: true }).first().isVisible());
        assert.deepEqual(errors, []);
      } finally { await browser.close(); }
    });
    assert.ok(requests.every((request) => request.method === "GET" && request.url.pathname === "/api/flights/search"));
  } finally {
    if (frontend) await stop(frontend);
    await app.close();
    await stop(backend);
  }
});
