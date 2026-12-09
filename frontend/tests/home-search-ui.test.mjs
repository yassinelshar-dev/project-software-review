import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { test } from "node:test";
import next from "next";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const listen = (server) => new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server.address().port)));
const stop = async (server) => { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)); };
const airport = (code) => ({ iataCode: code, name: code === "CAI" ? "Cairo International Airport" : "Dubai International Airport", cityId: code === "CAI" ? "cairo" : "dubai", countryCode: code === "CAI" ? "EG" : "AE", timeZone: code === "CAI" ? "Africa/Cairo" : "Asia/Dubai" });
const flightOption = (returning) => ({
  flightId: returning ? "000000000000000000000002" : "000000000000000000000001", cabinId: "000000000000000000000003", flightNumber: returning ? "RETURN1" : "OUT1",
  airline: { _id: "000000000000000000000004", name: "Synthetic Airline", code: "SA", currency: "EGP" },
  origin: airport(returning ? "DXB" : "CAI"), destination: airport(returning ? "CAI" : "DXB"), departureTime: returning ? "2099-01-17T06:00:00Z" : "2099-01-15T08:00:00Z", arrivalTime: returning ? "2099-01-17T10:00:00Z" : "2099-01-15T10:00:00Z",
  departureLocal: "2099-01-15T10:00:00", arrivalLocal: "2099-01-15T14:00:00", durationMinutes: 120, cabinClass: "Business", seatsRemaining: 8, price: 1234.125, totalPrice: 7777, currency: "EGP", freeBaggage: 1, maxBagWeightKg: 23,
});
const meta = { page: 1, pageSize: 10, totalItems: 1, totalPages: 1 };

// Loopback HTTP fixtures only: no shared backend, database, booking or payment calls.
test("homepage SSR and guest browser search integration", { timeout: 180000 }, async (t) => {
  const calls = [], navigations = [];
  let holdNavigation = null;
  const json = (res, status, body) => { res.writeHead(status, { "Content-Type": "application/json" }); res.end(JSON.stringify(body)); };
  const handler = (req, res) => {
    const url = new URL(req.url, "http://localhost");
    calls.push({ method: req.method, path: url.pathname, query: Object.fromEntries(url.searchParams) });
    if (req.method !== "GET") return json(res, 405, { message: "Mutations are unavailable in this isolated test." });
    if (url.pathname === "/api/auth/me") return json(res, 401, { code: "SESSION_EXPIRED", message: "Synthetic guest" });
    if (url.pathname === "/api/flights/search") {
      const tripType = url.searchParams.get("tripType"), leg = (returning) => ({ items: [flightOption(returning)], meta });
      return json(res, 200, { tripType, passengers: { adults: Number(url.searchParams.get("adults")), children: Number(url.searchParams.get("children")), infants: Number(url.searchParams.get("infants")), seatsRequired: 3 }, outbound: leg(false), ...(tripType === "round-trip" ? { return: leg(true) } : {}) });
    }
    if (url.pathname === "/api/hotels/search") return json(res, 200, { items: [{
      _id: "000000000000000000000005", name: "Synthetic Search Hotel", address: "Synthetic address", cityId: "cairo", countryCode: "EG", currency: "EGP", description: "", photos: [], amenities: ["WiFi"], starClass: 3, averageRating: null, ratingCount: 0, pricePerNight: 1500, availableRoomCount: 2, nights: 2, cheapestQualifyingRoomStayPrice: 3000,
    }], meta });
    return json(res, 404, { message: "Only controlled public search fixtures are available." });
  };
  const backend = createServer(handler), backendPort = await listen(backend);
  process.env.API_URL = `http://127.0.0.1:${backendPort}`;
  const app = next({ dev: false, dir: process.cwd() });
  let frontend, browser, context, page;
  try {
    await app.prepare();
    // Intercept browser API traffic BEFORE Next's fixed build-time rewrite.
    frontend = createServer((req, res) => req.url.startsWith("/api/") ? handler(req, res) : app.getRequestHandler()(req, res));
    const port = await listen(frontend), origin = `http://127.0.0.1:${port}`;
    browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL || "msedge" });
    context = await browser.newContext({ timezoneId: "Pacific/Honolulu" }); context.setDefaultTimeout(5000);
    await context.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (["/flights", "/hotels"].includes(url.pathname) && (url.searchParams.has("departureDate") || url.searchParams.has("checkInDate"))) {
        navigations.push(url.pathname + url.search);
        if (holdNavigation) await holdNavigation;
      }
      await route.continue();
    });
    page = await context.newPage();
    const runtimeErrors = []; page.on("pageerror", (error) => runtimeErrors.push(error.message));
    const searchCalls = () => calls.filter((call) => ["/api/flights/search", "/api/hotels/search"].includes(call.path));
    const open = async () => { await page.goto(origin); await page.waitForLoadState("networkidle"); calls.length = 0; navigations.length = 0; };
    const flights = () => page.getByRole("form", { name: "Flight search", exact: true });
    const hotels = () => page.getByRole("form", { name: "Hotel search", exact: true });
    const hotelTab = () => page.getByRole("tab", { name: "Hotels", exact: true });
    const flightTab = () => page.getByRole("tab", { name: "Flights", exact: true });
    const fillFlight = async (round = false) => {
      const form = flights();
      await form.getByLabel("Trip type").selectOption(round ? "round-trip" : "one-way");
      await form.getByLabel("Departure airport").selectOption("CAI"); await form.getByLabel("Arrival airport").selectOption("DXB");
      await form.getByLabel("Departure date").fill("2099-01-15");
      if (round) await form.getByLabel("Return date").fill("2099-01-17");
      await form.getByLabel("Adults").fill("2"); await form.getByLabel("Children").fill("1"); await form.getByLabel("Infants").fill("1");
      await form.getByLabel("Cabin class").selectOption("Premium Economy");
    };
    const fillHotel = async () => {
      const form = hotels(); await form.getByLabel("Country").selectOption("EG"); await form.getByLabel("City").selectOption("cairo");
      await form.getByLabel("Check-in").fill("2099-01-15"); await form.getByLabel("Check-out").fill("2099-01-17");
      await form.getByLabel("Guests").fill("4"); await form.getByLabel("Rooms").fill("2");
    };
    const finishNavigation = async (path) => {
      await page.waitForURL((url) => url.pathname === path);
      await page.waitForLoadState("networkidle");
      return Object.fromEntries(new URL(page.url()).searchParams);
    };

    await t.test("static server HTML contains search controls, SEO and all existing homepage content", async () => {
      const response = await fetch(origin); assert.equal(response.status, 200);
      const html = (await response.text()).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "").replace(/<!--[\s\S]*?-->/g, "");
      for (const text of ["Plan, book and share your next trip", "Start your search", "Where would you like to fly?", "Where would you like to stay?", "Itineraries", "Community", 'action="/flights"', 'action="/hotels"', 'href="/itineraries/public"', 'href="/blog"']) assert.ok(html.includes(text), text);
      assert.match(html, /<title>TravelPlanner: flights, hotels and itineraries<\/title>/);
      assert.match(html, /name="description" content="Start a one-way/);
      assert.equal(searchCalls().length, 0);
    });
    await t.test("guest access, official references and default flight/hotel selection without a search request", async () => {
      await open(); assert.equal(new URL(page.url()).pathname, "/"); assert.equal(await context.cookies().then((items) => items.length), 0);
      assert.equal(await flightTab().getAttribute("aria-selected"), "true"); assert.equal(await hotels().count(), 0);
      assert.equal(await flights().getByLabel("Departure airport").locator("option").count(), 9);
      await hotelTab().click(); assert.equal(await hotels().getByLabel("City").locator("option").count(), 9);
      assert.equal(await hotels().getByLabel("Guests").inputValue(), "2"); assert.equal(await hotels().getByLabel("Rooms").inputValue(), "1");
      assert.equal(searchCalls().length, 0);
      assert.equal(await page.getByText("Price and sorting", { exact: true }).count(), 0); assert.equal(await page.getByText("Price, guest rating and sorting", { exact: true }).count(), 0);
    });
    await t.test("flight required-field errors stay on home, focus the invalid field and make no API call", async () => {
      await open(); await flights().getByRole("button", { name: "Search flights", exact: true }).click();
      await page.getByText("Choose a departure airport from the official list.", { exact: true }).waitFor();
      assert.equal(await flights().getByLabel("Departure airport").evaluate((field) => field === document.activeElement), true);
      assert.equal(await flights().getByLabel("Departure airport").getAttribute("aria-invalid"), "true");
      assert.equal(new URL(page.url()).pathname, "/"); assert.equal(searchCalls().length, 0);
    });
    await t.test("flight airport/date/passenger validation reuses existing errors before navigation", async () => {
      await open(); await fillFlight();
      for (const [label, value, message] of [
        ["Arrival airport", "CAI", "Departure and arrival airports must differ."],
        ["Departure date", "2000-01-01", "Departure date cannot be in the past at the departure airport."],
        ["Adults", "0", "Enter a whole number of 1 or more."],
        ["Infants", "3", "Infants cannot exceed adults."],
        ["Adults", "8", "The booking flow supports at most 9 travellers, including infants."],
      ]) {
        await fillFlight(); const field = flights().getByLabel(label);
        if (label.includes("airport")) await field.selectOption(value); else await field.fill(value);
        await flights().getByRole("button", { name: "Search flights", exact: true }).click(); await page.getByText(message, { exact: true }).waitFor();
      }
      assert.equal(searchCalls().length, 0); assert.equal(new URL(page.url()).pathname, "/");
    });
    await t.test("round-trip return date is required and cannot precede departure", async () => {
      await open(); await fillFlight(true); await flights().getByLabel("Return date").fill("");
      await flights().getByRole("button", { name: "Search flights", exact: true }).click(); await page.getByText("Enter a valid return date for a round trip.", { exact: true }).waitFor();
      await flights().getByLabel("Return date").fill("2099-01-14"); await flights().getByRole("button", { name: "Search flights", exact: true }).click(); await page.getByText("Return date cannot be before departure date.", { exact: true }).waitFor();
      assert.equal(searchCalls().length, 0);
    });
    await t.test("one-way search reaches the actual merged results page with passenger composition and cabin preserved", async () => {
      await open(); await fillFlight(); await flights().getByRole("button", { name: "Search flights", exact: true }).click();
      const params = await finishNavigation("/flights");
      assert.deepEqual(params, { departureAirport: "CAI", arrivalAirport: "DXB", departureDate: "2099-01-15", tripType: "one-way", adults: "2", children: "1", infants: "1", cabinClass: "Premium Economy", sortBy: "price", sortOrder: "asc", currency: "EGP" });
      await page.getByText(/OUT1/).first().waitFor(); assert.equal(searchCalls().length, 1); assert.equal(searchCalls()[0].query.page, "1");
      assert.equal(await flights().getByLabel("Adults").inputValue(), "2"); assert.equal(await flights().getByLabel("Infants").inputValue(), "1");
    });
    await t.test("round-trip search preserves both dates, trip type, airports and counts through the real parser", async () => {
      await open(); await fillFlight(true); await flights().getByRole("button", { name: "Search flights", exact: true }).click();
      const params = await finishNavigation("/flights"); assert.equal(params.tripType, "round-trip"); assert.equal(params.returnDate, "2099-01-17");
      assert.equal(searchCalls()[0].query.tripType, "round-trip"); assert.equal(searchCalls()[0].query.returnDate, "2099-01-17");
      await page.getByRole("region", { name: "Return flights", exact: true }).waitFor();
    });
    await t.test("switching to one-way omits the stale return date in both URL and API query", async () => {
      await open(); await fillFlight(true); await flights().getByLabel("Trip type").selectOption("one-way");
      assert.equal(await flights().getByLabel("Return date").isDisabled(), true);
      await flights().getByRole("button", { name: "Search flights", exact: true }).click();
      const params = await finishNavigation("/flights"); assert.equal("returnDate" in params, false); assert.equal("returnDate" in searchCalls()[0].query, false);
    });
    await t.test("hotel required fields, incompatible destination, dates and counts validate before navigation", async () => {
      await open(); await hotelTab().click(); await hotels().getByRole("button", { name: "Search hotels", exact: true }).click(); await page.getByText("Choose a city or a country.", { exact: true }).waitFor();
      for (const [label, value, message] of [["Country", "AE", "This city does not belong to the selected country."], ["Check-in", "2000-01-01", "Check-in cannot be in the past (UTC today)."], ["Check-out", "2099-01-15", "Check-out must be after check-in."], ["Guests", "0", "Guest count must be a positive whole number."], ["Rooms", "1.5", "Room count must be a positive whole number."]]) {
        await fillHotel(); const field = hotels().getByLabel(label); if (label === "Country") await field.selectOption(value); else await field.fill(value);
        await hotels().getByRole("button", { name: "Search hotels", exact: true }).click(); await page.getByText(message, { exact: true }).waitFor();
      }
      assert.equal(searchCalls().length, 0); assert.equal(new URL(page.url()).pathname, "/");
    });
    await t.test("hotel search preserves destination, dates, guests and rooms through the real results parser", async () => {
      await open(); await hotelTab().click(); await fillHotel(); await hotels().getByRole("button", { name: "Search hotels", exact: true }).click();
      const params = await finishNavigation("/hotels");
      assert.deepEqual(params, { cityId: "cairo", countryCode: "EG", checkInDate: "2099-01-15", checkOutDate: "2099-01-17", guests: "4", rooms: "2", sortBy: "price", sortOrder: "asc", currency: "EGP" });
      await page.getByRole("heading", { name: "Synthetic Search Hotel", exact: true }).waitFor(); assert.equal(searchCalls().length, 1); assert.equal(searchCalls()[0].query.rooms, "2");
      assert.equal(await hotels().getByLabel("Guests").inputValue(), "4"); assert.equal(await hotels().getByLabel("Rooms").inputValue(), "2");
    });
    await t.test("existing hotel results form keeps full filters, native GET validation and search navigation", async () => {
      await open(); await hotelTab().click(); await fillHotel(); await hotels().getByRole("button", { name: "Search hotels", exact: true }).click(); await finishNavigation("/hotels");
      assert.equal(await hotels().getAttribute("novalidate"), null);
      await hotels().getByText("Price, guest rating and sorting", { exact: true }).click();
      await hotels().getByLabel("Minimum price / night").fill("0"); await hotels().getByLabel("Maximum price / night").fill("2000.125"); await hotels().getByLabel("Minimum guest rating").fill("2.5");
      await hotels().getByLabel("Sort by").selectOption("rating"); await hotels().getByLabel("Order").selectOption("desc");
      await hotels().getByRole("button", { name: "Search hotels", exact: true }).click();
      await page.waitForURL((url) => url.searchParams.get("sortBy") === "rating");
      const params = await finishNavigation("/hotels");
      assert.equal(params.guests, "4"); assert.equal(params.rooms, "2"); assert.equal(params.minPrice, "0"); assert.equal(params.maxPrice, "2000.125"); assert.equal(params.minRating, "2.5"); assert.equal(params.sortOrder, "desc");
      assert.equal(await hotels().getByRole("link", { name: "Clear search", exact: true }).getAttribute("href"), "/hotels");
    });
    await t.test("tab switches retain independent drafts and errors without cross-search parameter leakage", async () => {
      await open(); await fillFlight(true); await hotelTab().click(); await fillHotel(); await flightTab().click();
      assert.equal(await flights().getByLabel("Trip type").inputValue(), "round-trip"); assert.equal(await flights().getByLabel("Return date").inputValue(), "2099-01-17"); assert.equal(await flights().getByLabel("Cabin class").inputValue(), "Premium Economy");
      await hotelTab().click(); assert.equal(await hotels().getByLabel("Rooms").inputValue(), "2"); assert.equal(await hotels().getByLabel("Check-out").inputValue(), "2099-01-17");
      await hotels().getByLabel("Guests").fill("0"); await hotels().getByRole("button", { name: "Search hotels", exact: true }).click();
      await flightTab().click(); assert.equal(await page.getByText("Guest count must be a positive whole number.", { exact: true }).isVisible(), false);
      await hotelTab().click(); await page.getByText("Guest count must be a positive whole number.", { exact: true }).waitFor(); await hotels().getByLabel("Guests").fill("4"); await hotels().getByRole("button", { name: "Search hotels", exact: true }).click();
      const params = await finishNavigation("/hotels"); for (const key of ["tripType", "departureAirport", "returnDate", "adults", "infants", "cabinClass"]) assert.equal(key in params, false);
    });
    await t.test("tabs support arrow wrapping, Home/End, Space and focus entry into the selected panel", async () => {
      await open(); await flightTab().focus(); await page.keyboard.press("ArrowRight"); assert.equal(await hotelTab().getAttribute("aria-selected"), "true"); assert.equal(await hotelTab().evaluate((tab) => tab === document.activeElement), true);
      await page.keyboard.press("ArrowRight"); assert.equal(await flightTab().getAttribute("aria-selected"), "true");
      await page.keyboard.press("End"); assert.equal(await hotelTab().getAttribute("aria-selected"), "true");
      await page.keyboard.press("Home"); assert.equal(await flightTab().getAttribute("aria-selected"), "true");
      await page.keyboard.press("ArrowLeft"); await page.keyboard.press("Space"); await page.keyboard.press("Tab");
      assert.equal(await hotels().getByLabel("Country").evaluate((field) => field === document.activeElement), true);
      assert.equal(await flightTab().getAttribute("tabindex"), "-1");
    });
    await t.test("pending navigation is visible and repeated submission causes a single search navigation", async () => {
      await open(); await fillFlight(); await flights().getByLabel("Departure date").fill("2099-02-15"); let release;
      holdNavigation = new Promise((resolve) => { release = resolve; });
      try {
        await flights().evaluate((form) => { form.requestSubmit(); form.requestSubmit(); });
        // Next may immediately commit its prefetched route loading boundary, replacing home.
        await page.locator('button[aria-busy="true"], [aria-label="Loading"]').first().waitFor();
        if (await hotelTab().count()) assert.equal(await hotelTab().isDisabled(), true);
      } finally { holdNavigation = null; release(); }
      await finishNavigation("/flights"); await page.getByText(/OUT1/).first().waitFor();
      assert.equal(navigations.length, 1); assert.equal(searchCalls().length, 1);
    });
    await t.test("browser Back permits another search rather than retaining a stale submission lock", async () => {
      await open(); await fillFlight(); await flights().getByRole("button", { name: "Search flights", exact: true }).click(); await finishNavigation("/flights");
      await page.goBack(); await page.getByRole("heading", { name: "Start your search", exact: true }).waitFor(); await fillFlight(true); await flights().getByRole("button", { name: "Search flights", exact: true }).click();
      const params = await finishNavigation("/flights"); assert.equal(params.tripType, "round-trip");
    });
    await t.test("both search tabs and existing content fit 375, 768 and 1280 pixels", async () => {
      await open(); await mkdir(".next/pr8-screenshots", { recursive: true });
      for (const width of [375, 768, 1280]) {
        await page.setViewportSize({ width, height: 900 });
        for (const kind of ["flights", "hotels"]) {
          await page.getByRole("tab", { name: kind === "flights" ? "Flights" : "Hotels", exact: true }).click();
          if (kind === "flights") await fillFlight(true); else await fillHotel();
          await page.evaluate(() => { document.activeElement?.blur(); window.scrollTo(0, 0); });
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${kind} overflow at ${width}`);
          assert.equal(await page.getByRole("tab", { name: kind === "flights" ? "Flights" : "Hotels", exact: true }).getAttribute("aria-selected"), "true");
          assert.equal(await hotelTab().isDisabled(), false);
          await page.screenshot({ path: `.next/pr8-screenshots/${kind}-${width}.png`, fullPage: true, animations: "disabled" });
        }
      }
    });
    await t.test("no runtime browser errors or mutation requests", () => {
      assert.deepEqual(runtimeErrors, []); assert.ok(calls.every((call) => call.method === "GET"));
      assert.equal(calls.some((call) => /bookings|payments|holds|refunds/.test(call.path)), false);
    });
  } finally {
    await context?.close(); await browser?.close(); if (frontend) await stop(frontend); await app.close(); await stop(backend);
  }
});
