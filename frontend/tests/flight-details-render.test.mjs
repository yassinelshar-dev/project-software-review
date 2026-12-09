import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdir } from "node:fs/promises";
import { test } from "node:test";
import next from "next";

const id = "111111111111111111111111";
const listen = (server) => new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server.address().port)));
const stop = async (server) => { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)); };
const clean = (html) => html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "").replace(/<!--[\s\S]*?-->/g, "").replaceAll("\u00a0", " ");
const links = (html) => [...html.matchAll(/<a\b[^>]*href="([^"]+)"/g)].map((m) => m[1].replaceAll("&amp;", "&"));
const badgeLabels = (html) => [...html.matchAll(/<span\b[^>]*>(Available|Sold out|Unavailable)<\/span>/g)].map((match) => match[1]);
const fixture = () => ({
  _id: id, flightNumber: "TEST401", status: "Scheduled", departureTime: "2099-01-15T20:30:00Z", arrivalTime: "2099-01-16T00:30:00Z",
  // Deliberately inconsistent display strings prove that the page uses UTC + IANA zones.
  departureLocal: "2000-01-01T01:00:00", arrivalLocal: "2000-01-01T02:00:00", durationMinutes: 240,
  airline: { _id: "222222222222222222222222", name: "Synthetic Air", code: "SY", currency: "EGP", logoUrl: null },
  origin: { _id: "CAI", iataCode: "CAI", name: "Cairo International Airport", cityId: "cairo", countryCode: "EG", timeZone: "Africa/Cairo" },
  destination: { _id: "DXB", iataCode: "DXB", name: "Dubai International Airport", cityId: "dubai", countryCode: "AE", timeZone: "Asia/Dubai" },
  cabins: [
    { _id: "333333333333333333333333", cabinClass: "Economy", price: 1234.125, seatsRemaining: 1, freeBaggage: 1, maxBagWeightKg: 23 },
    { _id: "444444444444444444444444", cabinClass: "Business", price: 4321.5, seatsRemaining: 0, freeBaggage: 2, maxBagWeightKg: 32 },
  ],
  policy: { extraBagPrice: 250, maxExtraBags: 2, cancellationTiers: [{ daysBefore: 0, refundPercentage: 10 }, { daysBefore: 7, refundPercentage: 80 }] },
});

// Run after npm run build. In-memory responses only; no fixtures or shared DB records are created.
test("flight details production SSR and optional browser acceptance", { timeout: 90000 }, async (t) => {
  let data = fixture();
  let status = 200;
  const requests = [];
  const backend = createServer((req, res) => {
    requests.push({ method: req.method, path: req.url, cookie: req.headers.cookie });
    res.setHeader("Content-Type", "application/json");
    if (req.method !== "GET" || req.url !== `/api/flights/${id}`) return res.writeHead(404).end("{}");
    res.writeHead(status).end(JSON.stringify(status === 200 ? data : { message: "INTERNAL_SECRET_MUST_NOT_APPEAR", code: "SYNTHETIC_ERROR" }));
  });
  const backendPort = await listen(backend);
  process.env.API_URL = `http://127.0.0.1:${backendPort}`;
  const app = next({ dev: false, dir: process.cwd() });
  let frontend;
  try {
    await app.prepare();
    frontend = createServer(app.getRequestHandler());
    const port = await listen(frontend);
    const base = `http://127.0.0.1:${port}`;
    const render = async (query = "", flightId = id) => {
      // HTML-limited crawlers receive resolved metadata/not-found HTML before streaming begins.
      const response = await fetch(`${base}/flights/${flightId}${query}`, { headers: { "User-Agent": "Twitterbot", Cookie: "unrelated=do-not-forward" } });
      const raw = await response.text();
      return { status: response.status, html: clean(raw), raw };
    };
    await t.test("profile, metadata, UTC-to-airport times, overnight date and duration", async () => {
      const { html } = await render();
      for (const text of ["TEST401", "Synthetic Air", "Airline SY", "Cairo International Airport", "Dubai International Airport", "15 Jan 2099, 22:30", "16 Jan 2099, 04:30", "Africa/Cairo", "Asia/Dubai", "4h 0m", "cairo", "EG"]) assert.ok(html.toLowerCase().includes(text.toLowerCase()), text);
      assert.match(html, /<title>TEST401: CAI to DXB.*Synthetic Air/);
      assert.match(html, /<meta name="description" content="View Synthetic Air flight TEST401/);
      assert.ok(!html.includes("2000"));
      assert.equal(requests.length, 1, "one request shared by metadata and page");
      assert.equal(requests[0].cookie, undefined, "public details do not forward cookies");
    });
    await t.test("cabins, EGP fares, actual remaining seats, allowances and policy tiers", async () => {
      const { html } = await render();
      assert.deepEqual(badgeLabels(html), ["Available", "Sold out"]);
      for (const text of ["Economy", "Business", "EGP 1,234.13", "EGP 4,321.50", "1 seats remaining", "0 seats remaining", "Sold out", "1 bag(s) per passenger", "23 kg", "EGP 250.00", "Maximum extra bags per passenger: 2", "7 day(s) before departure: 80%", "0 day(s) before departure: 10%", "not a complete booking price", "including infants"]) assert.ok(html.includes(text), text);
      assert.ok(html.includes("Synthetic Air: logo unavailable"));
      assert.equal(links(html).filter((href) => href.includes("/book?")).length, 0, "requires a cabin choice");
    });
    await t.test("selected cabin and total travellers reach the existing booking route without a seat-count assumption", async () => {
      const { html } = await render("?cabin=Economy&passengers=4");
      assert.ok(links(html).includes(`/flights/${id}/book?cabin=Economy&passengers=4`));
      assert.ok(html.includes("not the number of seats required"));
      assert.ok(!html.includes("EGP 4,936"));
    });
    await t.test("sold-out and empty cabin states have no booking link", async () => {
      assert.ok(!links((await render("?cabin=Business")).html).some((href) => href.includes("/book?")));
      data = { ...fixture(), cabins: [] };
      assert.ok((await render()).html.includes("No cabins available"));
      data = fixture();
    });
    for (const state of ["Cancelled", "Departed", "past-scheduled"]) await t.test(`${state} blocks booking`, async () => {
      data = { ...fixture(), cabins: [{ ...fixture().cabins[0], seatsRemaining: 10 }, fixture().cabins[1]], ...(state === "past-scheduled" ? { departureTime: "2000-01-01T10:00:00Z" } : { status: state }) };
      const { html } = await render("?cabin=Economy");
      assert.deepEqual(badgeLabels(html), ["Unavailable", "Unavailable"]);
      assert.ok(html.includes("10 seats remaining"), "actual inventory remains visible on unavailable flights");
      assert.ok(html.includes("0 seats remaining"));
      assert.ok(html.includes(state === "Cancelled" ? "This flight is cancelled" : "This flight has departed"));
      assert.ok(!links(html).some((href) => href.includes("/book?")));
      data = fixture();
    });
    await t.test("unknown or invalid cabin availability shows Unavailable without hiding supplied counts", async () => {
      for (const seatsRemaining of [undefined, null, -1, 1.5]) {
        data = { ...fixture(), cabins: [{ ...fixture().cabins[0], seatsRemaining }] };
        const { html } = await render("?cabin=Economy");
        assert.deepEqual(badgeLabels(html), ["Unavailable"]);
        assert.ok(html.includes(`${seatsRemaining == null ? "Not provided" : seatsRemaining} seats remaining`));
        assert.ok(!links(html).some((href) => href.includes("/book?")));
      }
      data = { ...fixture(), cabins: [{ ...fixture().cabins[0], price: -1 }] };
      assert.deepEqual(badgeLabels((await render()).html), ["Unavailable"]);
      data = fixture();
    });
    await t.test("booking-form errors and round-trip context do not relabel eligible cabin inventory", async () => {
      for (const query of ["?cabin=Economy&passengers=0", "?cabin=Economy&passengers=1&passengers=2", "?cabin=Invented", "?tripType=round-trip", "?tripType=bad"]) {
        const { html } = await render(query);
        assert.deepEqual(badgeLabels(html), ["Available", "Sold out"], query);
        assert.ok(!links(html).some((href) => href.includes("/book?")), query);
      }
    });
    await t.test("missing logo and optional policy fields have honest fallbacks", async () => {
      data = { ...fixture(), policy: null, cabins: [{ ...fixture().cabins[0], freeBaggage: undefined, maxBagWeightKg: undefined }] };
      const { html } = await render();
      for (const text of ["logo unavailable", "No cancellation tiers provided", "Price per extra bag: Not provided", "Free baggage: Not provided", "Maximum weight per bag: Not provided"]) assert.ok(html.includes(text), text);
      data = fixture();
    });
    await t.test("provided logo, zero extra-bag limit and absent extra-bag price are preserved", async () => {
      data = { ...fixture(), airline: { ...fixture().airline, logoUrl: "https://assets.example/logo.png" }, policy: { extraBagPrice: null, maxExtraBags: 0, cancellationTiers: [] } };
      const { html } = await render();
      assert.ok(html.includes('src="https://assets.example/logo.png"'));
      assert.ok(html.includes("Price per extra bag: Not provided"));
      assert.ok(html.includes("Maximum extra bags per passenger: 0"));
      assert.ok(html.includes("No cancellation tiers provided"));
      data = fixture();
    });
    await t.test("invalid timezone/offset-free instant never becomes browser-local time", async () => {
      data = { ...fixture(), departureTime: "2099-01-15T20:30:00", destination: { ...fixture().destination, timeZone: "Invalid/Zone" } };
      const { html } = await render("?cabin=Economy");
      assert.equal((html.match(/Local time unavailable/g) ?? []).length, 2);
      assert.ok(!links(html).some((href) => href.includes("/book?")));
      data = fixture();
    });
    await t.test("round-trip context is never converted into one-way booking; search context survives", async () => {
      const returnTo = "/flights?departureAirport=CAI&arrivalAirport=DXB&tripType=round-trip&returnDate=2099-01-17&adults=2&infants=1";
      const { html } = await render(`?cabin=Economy&passengers=3&returnId=555555555555555555555555&returnTo=${encodeURIComponent(returnTo)}`);
      assert.ok(html.includes("Continue your round trip from search"));
      assert.ok(links(html).includes(returnTo));
      assert.ok(!links(html).some((href) => href.includes("/book?")));
    });
    await t.test("invalid and repeated preferences cannot initiate booking", async () => {
      for (const query of ["?cabin=Economy&passengers=0", "?cabin=Economy&passengers=1&passengers=2", "?cabin=Invented", "?cabin=Economy&tripType=bad"]) {
        assert.ok(!links((await render(query)).html).some((href) => href.includes("/book?")), query);
      }
    });
    await t.test("malformed IDs avoid API calls; missing flights use noindex not-found UI", async () => {
      const before = requests.length;
      const malformed = await render("", "bad-id");
      // With loading.tsx, Next can stream the not-found boundary as RSC for hydration.
      // Verify its payload here and its visible rendered state in the browser test below.
      assert.ok(malformed.raw.includes("Flight not found"));
      assert.equal(requests.length, before);
      status = 404;
      const missing = await render();
      assert.ok(missing.raw.includes("Flight not found"));
      assert.match(missing.raw, /name="robots" content="noindex/);
      status = 200;
    });
    await t.test("backend error hides internal messages, preserves retry preferences and recovers", async () => {
      status = 503;
      const { html } = await render("?cabin=Economy&passengers=4");
      assert.ok(html.includes("Could not load flight"));
      assert.ok(!html.includes("INTERNAL_SECRET"));
      assert.ok(links(html).includes(`/flights/${id}?cabin=Economy&passengers=4`));
      status = 200;
      assert.ok((await render()).html.includes("TEST401"));
    });
    await t.test("guest booking preserves the entire booking URL through the existing login-return route", async () => {
      const booking = `/flights/${id}/book?cabin=Premium+Economy&passengers=4&returnId=555555555555555555555555`;
      const response = await fetch(base + booking, { redirect: "manual" });
      assert.equal(response.status, 307);
      const location = new URL(response.headers.get("location"), base);
      assert.equal(location.pathname, "/session/refresh");
      assert.equal(location.searchParams.get("returnTo"), booking);
    });
    await t.test("browser interaction, broken logo fallback, expiry and responsive layouts", { skip: !process.env.FLIGHT_BROWSER_MODULE }, async () => {
      const { chromium } = await import(process.env.FLIGHT_BROWSER_MODULE);
      const browser = await chromium.launch({ channel: process.env.FLIGHT_BROWSER_CHANNEL ?? "msedge", headless: true });
      try {
        const page = await browser.newPage();
        const apiMethods = [];
        await page.route("**/api/**", (route) => { apiMethods.push(route.request().method()); return route.fulfill({ status: 401, contentType: "application/json", body: '{"message":"Guest"}' }); });
        data = { ...fixture(), airline: { ...fixture().airline, logoUrl: "/missing-test-logo.png" } };
        await page.goto(`${base}/flights/${id}`);
        await page.getByRole("radio", { name: "Select Economy", exact: true }).check();
        const count = page.getByRole("spinbutton", { name: "Travellers, including infants" });
        await count.fill("4");
        await assert.doesNotReject(() => page.getByRole("link", { name: "Continue to booking", exact: true }).waitFor());
        assert.equal(await page.getByRole("link", { name: "Continue to booking", exact: true }).getAttribute("href"), `/flights/${id}/book?cabin=Economy&passengers=4`);
        assert.equal(await page.getByRole("radio", { name: "Select Business", exact: true }).isDisabled(), true);
        await count.fill("0");
        assert.ok(await page.getByRole("button", { name: "Continue to booking", exact: true }).isDisabled());
        assert.equal(await page.getByText("Available", { exact: true }).count(), 1);
        assert.equal(await page.getByText("Sold out", { exact: true }).count(), 1);
        await count.fill("4");
        await page.goto(`${base}/flights/${id}?cabin=Economy&passengers=2`);
        assert.equal(await page.getByRole("spinbutton", { name: "Travellers, including infants" }).inputValue(), "2");
        await page.goto(`${base}/flights/${id}?cabin=Economy&passengers=4`);
        await page.getByLabel("Synthetic Air: logo unavailable").waitFor();
        await mkdir(".next/flight-details-checks", { recursive: true });
        for (const width of [375, 768, 1280]) {
          await page.setViewportSize({ width, height: 1000 });
          await page.evaluate(() => { document.activeElement?.blur(); window.scrollTo(0, 0); });
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `no overflow at ${width}px`);
          await page.screenshot({ path: `.next/flight-details-checks/${width}.png`, fullPage: true });
        }
        data = { ...fixture(), departureTime: new Date(Date.now() + 3500).toISOString() };
        await page.goto(`${base}/flights/${id}?cabin=Economy`);
        await page.getByRole("link", { name: "Continue to booking", exact: true }).waitFor();
        assert.equal(await page.getByText("Available", { exact: true }).count(), 1);
        await page.getByText("This flight has departed. Booking is unavailable.", { exact: true }).waitFor({ timeout: 10000 });
        assert.ok(await page.getByRole("button", { name: "Continue to booking", exact: true }).isDisabled());
        assert.equal(await page.getByText("Unavailable", { exact: true }).count(), 2);
        assert.equal(await page.getByText("Available", { exact: true }).count(), 0);
        assert.equal(await page.getByText("Sold out", { exact: true }).count(), 0);
        assert.equal(await page.getByText("1 seats remaining", { exact: true }).count(), 1);
        await page.goto(`${base}/flights/bad-id`);
        await page.getByRole("heading", { name: "Flight not found", exact: true }).waitFor();
        status = 404;
        await page.goto(`${base}/flights/${id}`);
        await page.getByRole("heading", { name: "Flight not found", exact: true }).waitFor();
        status = 200;
        assert.ok(apiMethods.every((method) => method === "GET"));
        data = fixture();
      } finally { await browser.close(); }
    });
    assert.ok(requests.every((req) => req.method === "GET"), "no booking/hold/payment writes");
  } finally {
    if (frontend) await stop(frontend);
    await app.close();
    await stop(backend);
  }
});
