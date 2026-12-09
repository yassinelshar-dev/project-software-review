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
const id = (n) => n.toString(16).padStart(24, "0");
const airlineId = id(500), route = "/moderator/airline/flights";
const airport = (code) => ({ _id: code, iataCode: code, name: code === "CAI" ? "Cairo International Airport" : "Dubai International Airport", cityId: code.toLowerCase(), countryCode: code === "CAI" ? "EG" : "AE", timeZone: code === "CAI" ? "Africa/Cairo" : "Asia/Dubai" });
const cabinFixture = (n) => ({ _id: id(n + 100), flightId: id(n), cabinClass: "Economy", seatCount: 10, bookedSeats: 3, heldSeats: 2, seatsRemaining: 5, price: 1234.125, freeBaggage: 1, maxBagWeightKg: 23 });
const flightFixture = (n, status = "Scheduled") => ({
  _id: id(n), airlineId, flightNumber: `SA${n}`, departureAirport: "CAI", arrivalAirport: "DXB",
  departureTime: "2099-01-15T08:00:00Z", arrivalTime: "2099-01-15T10:00:00Z", departureDate: "2099-01-15", status,
  origin: airport("CAI"), destination: airport("DXB"), departureLocal: "2099-01-15T10:00:00", arrivalLocal: "2099-01-15T14:00:00", currency: "EGP", cabins: n === 1 ? [cabinFixture(n)] : [],
});

// Both SSR requests and browser /api requests terminate here. No database, payment or notification service exists.
test("flight management production SSR and browser workflows with isolated HTTP mocks", { timeout: 240000 }, async (t) => {
  let flights, airline, mode, mutationError, mutationDelay, readDelay, failAfterWrite, readFailure;
  const calls = [];
  function reset() {
    flights = [...Array.from({ length: 12 }, (_, i) => flightFixture(i + 1)), flightFixture(13, "Departed"), flightFixture(14, "Cancelled")];
    airline = { _id: airlineId, name: "Synthetic Airline", code: "SA", currency: "EGP", status: "active", policy: null };
    mode = "airline_moderator"; mutationError = null; mutationDelay = 0; readDelay = 0; failAfterWrite = false; readFailure = false; calls.length = 0;
  }
  reset();
  const json = (res, status, body) => { res.writeHead(status, { "Content-Type": "application/json" }); res.end(JSON.stringify(body)); };
  const handler = async (req, res) => {
    const url = new URL(req.url, "http://localhost"), path = url.pathname;
    const record = { method: req.method, path, query: Object.fromEntries(url.searchParams) }; calls.push(record);
    if (path === "/api/auth/refresh") return json(res, 401, { code: "SESSION_EXPIRED", message: "Synthetic session ended" });
    if (path === "/api/auth/me") {
      if (["guest", "expired"].includes(mode)) return json(res, 401, { code: "SESSION_EXPIRED", message: "Synthetic session ended" });
      if (["suspended", "account-deactivated"].includes(mode)) return json(res, 403, { code: "ACCOUNT_SUSPENDED", message: "Synthetic account restricted" });
      return json(res, 200, { id: id(700), name: "Synthetic Moderator", email: "moderator@example.invalid", role: ["user", "admin", "hotel_moderator"].includes(mode) ? mode : "airline_moderator", status: "active", mustChangePassword: mode === "forced", emailVerified: true });
    }
    if (path === "/api/notifications") return json(res, 200, { items: [], meta: { page: 1, pageSize: 10, totalItems: 0, totalPages: 0 } });
    if (path === "/api/airlines/mine" || path === "/api/flights/mine") {
      if (readDelay) await new Promise((resolve) => setTimeout(resolve, readDelay));
      if (mode === "missing-assignment") return json(res, 403, { code: "NOT_ASSIGNED_PROVIDER", message: "No airline is assigned to this moderator" });
      if (mode === "missing-airline") return json(res, 404, { message: "Airline not found" });
      if (mode === "error" || readFailure) return json(res, 503, { message: "Synthetic list unavailable" });
      if (path === "/api/airlines/mine") return json(res, 200, airline);
      const page = Number(url.searchParams.get("page") || 1), status = url.searchParams.get("status");
      const filtered = mode === "empty" ? [] : flights.filter((flight) => !status || flight.status === status);
      return json(res, 200, { items: filtered.slice((page - 1) * 10, page * 10), meta: { page, pageSize: 10, totalItems: filtered.length, totalPages: Math.ceil(filtered.length / 10) } });
    }
    if (["POST", "PATCH"].includes(req.method)) {
      let body = ""; for await (const chunk of req) body += chunk;
      record.body = JSON.parse(body);
      if (mutationDelay) await new Promise((resolve) => setTimeout(resolve, mutationDelay));
      if (mutationError) return json(res, mutationError.status, mutationError.body);
      if (path === "/api/flights" && req.method === "POST") {
        const flight = { ...flightFixture(900), ...record.body, _id: id(900), flightNumber: record.body.flightNumber.trim().toUpperCase(), departureTime: "2099-01-15T08:00:00Z", arrivalTime: "2099-01-15T10:00:00Z", cabins: [] };
        flights.unshift(flight); if (failAfterWrite) readFailure = true;
        const { origin, destination, currency, cabins, ...result } = flight; void origin; void destination; void currency; void cabins;
        return json(res, 201, result);
      }
      const match = /^\/api\/flights\/([a-f0-9]{24})(?:\/(cancel|cabins)(?:\/([a-f0-9]{24}))?)?$/.exec(path);
      if (!match) return json(res, 404, { message: "Unexpected mutation URL" });
      const flight = flights.find((item) => item._id === match[1]);
      if (!flight) return json(res, 404, { message: "Flight not found" });
      if (flight.airlineId !== airline._id) return json(res, 403, { message: "You can only manage your assigned airline" });
      if (flight.status !== "Scheduled") return json(res, 409, { message: "Only Scheduled flights can be changed" });
      let result;
      if (match[2] === "cancel") { flight.status = "Cancelled"; result = { _id: flight._id, status: flight.status }; }
      else if (match[2] === "cabins") {
        if (match[3]) {
          result = flight.cabins.find((item) => item._id === match[3]);
          Object.assign(result, record.body); delete result.seatsRemaining;
        } else {
          if (flight.cabins.some((item) => item.cabinClass === record.body.cabinClass)) return json(res, 409, { message: "Duplicate cabin category" });
          result = { _id: id(950 + flight.cabins.length), flightId: flight._id, ...record.body, bookedSeats: 0, heldSeats: 0 };
          flight.cabins.push(result);
        }
      } else { Object.assign(flight, record.body); if (record.body.arrivalLocal) flight.arrivalTime = "2099-01-15T11:00:00Z"; result = flight; }
      if (failAfterWrite) readFailure = true;
      return json(res, 200, result);
    }
    return json(res, 404, { message: "Only controlled fixture endpoints are available" });
  };
  const backend = createServer((req, res) => { void handler(req, res).catch((error) => json(res, 500, { message: error.message })); });
  const backendPort = await listen(backend);
  process.env.API_URL = `http://127.0.0.1:${backendPort}`;
  const app = next({ dev: false, dir: process.cwd() });
  let frontend, browser, context, page;
  try {
    await app.prepare();
    // Intercept APIs BEFORE the build-time rewrite so browser mutations cannot reach any real backend.
    frontend = createServer((req, res) => req.url.startsWith("/api/") ? void handler(req, res).catch((error) => json(res, 500, { message: error.message })) : app.getRequestHandler()(req, res));
    const port = await listen(frontend), origin = `http://127.0.0.1:${port}`;
    browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL || "msedge" });
    context = await browser.newContext({ timezoneId: "Pacific/Honolulu" }); context.setDefaultTimeout(5000);
    await context.route("**/*", (route) => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    page = await context.newPage();
    const errors = []; page.on("pageerror", (error) => errors.push(error.message));
    const open = async (query = "", guest = false) => {
      await context.clearCookies();
      if (!guest) await context.addCookies([{ name: "access_token", value: "synthetic-only", url: origin }]);
      await page.goto(`${origin}${route}${query}`);
      if (["guest", "expired", "user", "admin", "hotel_moderator", "forced"].includes(mode)) {
        const expected = ["guest", "expired"].includes(mode) ? "/login" : mode === "forced" ? "/change-password" : "/forbidden";
        await page.waitForURL((url) => url.pathname === expected);
      } else await page.waitForLoadState("networkidle");
    };
    const card = (number = "SA1") => page.locator("section").filter({ has: page.getByRole("heading", { name: number, exact: true }) });
    const mutations = () => calls.filter((call) => ["POST", "PATCH"].includes(call.method) && call.path.startsWith("/api/flights"));
    const beginCreate = async () => { await page.getByRole("button", { name: "New flight", exact: true }).click(); return page.getByRole("form", { name: "Create flight", exact: true }); };
    const fillFlight = async (form, number = "SA900") => {
      await form.getByLabel("Flight number").fill(number);
      await form.getByLabel("Departure airport").selectOption("CAI");
      await form.getByLabel("Arrival airport").selectOption("DXB");
      await form.getByLabel("Departure local date and time").fill("2099-01-15T10:00");
      await form.getByLabel("Arrival local date and time").fill("2099-01-15T14:00");
    };
    const fillCabin = async (form, cabinClass = "Business") => {
      await form.getByLabel("Cabin class").selectOption(cabinClass);
      for (const [label, value] of [["Seat capacity", "20"], ["Price (EGP)", "2500.125"], ["Free baggage (bags)", "0"], ["Maximum weight per bag (kg)", "23.5"]]) await form.getByLabel(label).fill(value);
    };

    await t.test("initial flight list is in server HTML, ten per page with local times, fares and inventory", async () => {
      reset();
      const response = await fetch(`${origin}${route}`, { headers: { Cookie: "access_token=synthetic-only" } });
      assert.equal(response.status, 200);
      const html = (await response.text()).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "").replace(/<!--[\s\S]*?-->/g, "");
      for (const value of ["SA1", "SA10", "Africa/Cairo", "Asia/Dubai", "5 remaining", "3 booked", "2 held", "EGP"]) assert.ok(html.includes(value), value);
      assert.equal(html.includes(">SA11<"), false);
      assert.ok(calls.some((call) => call.path === "/api/flights/mine" && call.query.page === "1"));
      await open(); assert.equal(await page.getByRole("button", { name: "View details", exact: true }).count(), 10);
      assert.match(await card().innerText(), /10:00/); assert.match(await card().innerText(), /14:00/);
      assert.equal(await card().getByRole("link", { name: "View bookings" }).getAttribute("href"), `${route}/${id(1)}/bookings`);
      await card().getByRole("button", { name: "View details", exact: true }).click(); await card().getByText(id(1), { exact: true }).waitFor();
    });
    await t.test("pagination preserves status, filter resets to first page, and effective status controls actions", async () => {
      reset(); await open("?status=Scheduled");
      await page.getByRole("link", { name: "Next page", exact: true }).click(); await page.waitForURL(/page=2/);
      assert.equal(new URL(page.url()).searchParams.get("status"), "Scheduled"); await card("SA11").waitFor();
      await page.getByLabel("Flight status").selectOption("Departed"); await page.getByRole("button", { name: "Apply filter" }).click(); await card("SA13").waitFor();
      assert.equal(new URL(page.url()).searchParams.has("page"), false);
      assert.equal(await card("SA13").getByRole("button", { name: "Edit flight", exact: true }).count(), 0);
      assert.equal(await card("SA13").getByRole("button", { name: "Cancel flight", exact: true }).count(), 0);
      await open("?status=Cancelled"); assert.equal(await card("SA14").getByRole("button", { name: "Manage cabins", exact: true }).count(), 0);
    });
    await t.test("empty and out-of-range pages recover, malformed query never reaches flight API", async () => {
      reset(); mode = "empty"; await open(); await page.getByRole("heading", { name: "No flights found" }).waitFor();
      reset(); await open("?page=8"); await page.getByRole("link", { name: "Return to first page" }).waitFor();
      for (const query of ["?page=0", "?page=1.5", "?status=scheduled", "?page=1&page=2"]) {
        calls.length = 0; await open(query); await page.getByText("Invalid page or flight status.", { exact: true }).waitFor();
        assert.equal(calls.some((call) => call.path === "/api/flights/mine"), false);
      }
    });
    await t.test("API error retry and visible loading state", async () => {
      reset(); mode = "error"; await open(); await page.getByText("Synthetic list unavailable", { exact: true }).waitFor();
      mode = "airline_moderator"; readDelay = 350;
      await page.getByRole("button", { name: "Retry loading flights" }).click(); await page.getByText("Refreshing your flights…", { exact: true }).waitFor();
      await card().waitFor(); readDelay = 0;
    });
    await t.test("guest, expired, wrong-role and first-password-change protections", async () => {
      reset(); mode = "guest"; await open("", true); assert.equal(new URL(page.url()).pathname, "/login"); assert.equal(new URL(page.url()).searchParams.get("returnTo"), route);
      for (const role of ["expired", "user", "admin", "hotel_moderator", "forced"]) {
        reset(); mode = role; await open();
        assert.equal(new URL(page.url()).pathname, role === "expired" ? "/login" : role === "forced" ? "/change-password" : "/forbidden");
        assert.equal(await page.getByRole("button", { name: "New flight", exact: true }).count(), 0);
        assert.equal(calls.some((call) => call.path === "/api/flights/mine"), false);
      }
    });
    await t.test("missing assignment, missing airline and restricted accounts expose no management controls", async () => {
      for (const value of ["missing-assignment", "missing-airline", "suspended", "account-deactivated"]) {
        reset(); mode = value; await open();
        assert.equal(await page.getByRole("button", { name: "New flight", exact: true }).count(), 0);
      }
      reset(); mode = "missing-assignment"; await open(); await page.getByText("No airline is assigned to this moderator", { exact: true }).waitFor();
    });
    await t.test("deactivated provider preserves reads and existing management but disables creation", async () => {
      reset(); airline.status = "deactivated"; await open();
      await page.getByText("Airline deactivated", { exact: true }).waitFor(); assert.equal(await page.getByRole("button", { name: "New flight", exact: true }).isDisabled(), true);
      assert.equal(await card().getByRole("button", { name: "Edit flight", exact: true }).isEnabled(), true);
      assert.equal(await card().getByRole("button", { name: "Cancel flight", exact: true }).isEnabled(), true);
    });
    await t.test("foreign flights and URL airline spoofing never provide management actions", async () => {
      reset(); flights[0].airlineId = id(999); await open(`?airlineId=${id(999)}`);
      assert.equal(await card().count(), 0);
      const form = await beginCreate(); await fillFlight(form); await form.getByRole("button", { name: "Create flight", exact: true }).click();
      await card("SA900").waitFor(); assert.equal(mutations()[0].body.airlineId, airlineId);
      assert.equal(calls.filter((call) => call.path === "/api/flights/mine").some((call) => "airlineId" in call.query), false);
    });
    await t.test("flight validation blocks required fields, identical airports and UTC arrival-before-departure", async () => {
      reset(); await open(); const form = await beginCreate();
      await form.getByRole("button", { name: "Create flight", exact: true }).click(); await form.getByText("Enter a flight number.", { exact: true }).waitFor();
      await fillFlight(form); await form.getByLabel("Arrival airport").selectOption("CAI"); await form.getByRole("button", { name: "Create flight", exact: true }).click(); await form.getByText("Departure and arrival airports must differ.").waitFor();
      await form.getByLabel("Arrival airport").selectOption("DXB"); await form.getByLabel("Arrival local date and time").fill("2099-01-15T11:00"); await form.getByRole("button", { name: "Create flight", exact: true }).click(); await form.getByText("Arrival must be after departure in absolute time.").waitFor();
      assert.equal(mutations().length, 0);
    });
    await t.test("create payload uses assigned airline and airport wall times; rapid submissions create once", async () => {
      reset(); await open(); const form = await beginCreate(); await fillFlight(form); mutationDelay = 350;
      await form.evaluate((form) => { form.requestSubmit(); form.requestSubmit(); });
      await card("SA900").waitFor();
      assert.deepEqual(mutations().map((call) => call.body), [{ airlineId, flightNumber: "SA900", departureAirport: "CAI", departureLocal: "2099-01-15T10:00", arrivalAirport: "DXB", arrivalLocal: "2099-01-15T14:00" }]);
      assert.equal(await page.getByRole("form", { name: "Create flight", exact: true }).count(), 0);
      assert.equal(await card("SA900").count(), 1); mutationDelay = 0;
    });
    await t.test("backend duplicate-flight message and field errors are displayed accurately", async () => {
      reset(); await open(); const form = await beginCreate(); await fillFlight(form);
      mutationError = { status: 409, body: { message: "Duplicate flight number on this departure date", details: [{ field: "flightNumber", messages: ["Choose another flight number"] }] } };
      await form.getByRole("button", { name: "Create flight", exact: true }).click(); await form.getByText("Duplicate flight number on this departure date").waitFor(); await form.getByText("Choose another flight number").waitFor();
      assert.equal(mutations().length, 1);
    });
    await t.test("partial flight/cabin failure retries only the failed cabin on the saved flight", async () => {
      reset(); await open(); const form = await beginCreate(); await fillFlight(form); await form.getByRole("button", { name: "Create flight", exact: true }).click();
      const created = card("SA900"); await created.getByRole("button", { name: "Add cabin class", exact: true }).click();
      const cabin = created.getByRole("form", { name: "Add cabin", exact: true }); await fillCabin(cabin);
      mutationError = { status: 400, body: { message: "Synthetic cabin validation rejection", details: [{ field: "price", messages: ["Price rejected"] }] } };
      await cabin.getByRole("button", { name: "Add cabin", exact: true }).click(); await cabin.getByText("Price rejected", { exact: true }).waitFor();
      mutationError = null; mutationDelay = 250; await cabin.evaluate((form) => { form.requestSubmit(); form.requestSubmit(); }); await created.getByText("Business", { exact: true }).waitFor(); mutationDelay = 0;
      assert.equal(mutations().filter((call) => call.path === "/api/flights").length, 1);
      const cabinCalls = mutations().filter((call) => call.path.endsWith("/cabins")); assert.equal(cabinCalls.length, 2);
      assert.ok(cabinCalls.every((call) => call.path === `/api/flights/${id(900)}/cabins`));
      assert.deepEqual(cabinCalls[1].body, { cabinClass: "Business", seatCount: 20, price: 2500.125, freeBaggage: 0, maxBagWeightKg: 23.5 });
      assert.equal(await page.getByRole("button", { name: "New flight", exact: true }).isDisabled(), true);
    });
    await t.test("save then failed refresh retries GET only and retains the created flight identity", async () => {
      reset(); await open(); const form = await beginCreate(); await fillFlight(form); failAfterWrite = true;
      await form.getByRole("button", { name: "Create flight", exact: true }).click(); await page.getByRole("heading", { name: "Could not refresh flights" }).waitFor();
      await card("SA900").waitFor(); assert.equal(await card("SA900").getByRole("button", { name: "Add cabin class" }).isDisabled(), true);
      failAfterWrite = false; readFailure = false; await page.getByRole("button", { name: "Retry loading flights" }).click(); await page.getByRole("heading", { name: "Could not refresh flights" }).waitFor({ state: "hidden" });
      assert.equal(mutations().filter((call) => call.path === "/api/flights").length, 1); assert.equal(await card("SA900").count(), 1);
    });
    await t.test("uncertain creation response locks submission and never silently retries", async () => {
      reset(); await open(); const form = await beginCreate(); await fillFlight(form);
      mutationError = { status: 503, body: { message: "Synthetic lost response" } }; await form.getByRole("button", { name: "Create flight", exact: true }).click();
      await form.getByText(/The result is uncertain/).waitFor(); assert.equal(await form.getByRole("button", { name: "Create flight", exact: true }).isDisabled(), true);
      assert.equal(mutations().length, 1);
    });
    await t.test("cabin validation, uniqueness options, snapshot capacity and backend concurrent-capacity rejection", async () => {
      reset(); await open(); await card().getByRole("button", { name: "Manage cabins", exact: true }).click(); await card().getByRole("button", { name: "Add cabin class", exact: true }).click();
      let form = card().getByRole("form", { name: "Add cabin", exact: true }); assert.equal(await form.getByRole("option", { name: "Economy", exact: true }).count(), 0);
      await form.getByRole("button", { name: "Add cabin", exact: true }).click(); await form.getByText("Choose a cabin class.").waitFor(); assert.equal(mutations().length, 0);
      await form.getByRole("button", { name: "Close cabin form" }).click(); await card().getByRole("button", { name: "Edit Economy", exact: true }).click();
      form = card().getByRole("form", { name: "Edit Economy cabin", exact: true }); await form.getByLabel("Seat capacity").fill("4"); await form.getByRole("button", { name: "Save cabin" }).click(); await form.getByText("Capacity must be at least 5 (booked + held).").waitFor(); assert.equal(mutations().length, 0);
      await form.getByLabel("Seat capacity").fill("5"); mutationError = { status: 409, body: { message: "Seat count cannot be below booked plus held seats (FLT-05)" } }; await form.getByRole("button", { name: "Save cabin" }).click(); await form.getByText("Seat count cannot be below booked plus held seats (FLT-05)").waitFor();
      mutationError = null; await form.getByRole("button", { name: "Save cabin" }).click(); await card().getByText("0 remaining / 5 seats", { exact: true }).waitFor();
      assert.deepEqual(mutations().at(-1).body, { seatCount: 5 });
    });
    await t.test("cabin price editing submits only price, never booking prices or counters", async () => {
      reset(); await open(); await card().getByRole("button", { name: "Manage cabins", exact: true }).click(); await card().getByRole("button", { name: "Edit Economy", exact: true }).click();
      const form = card().getByRole("form", { name: "Edit Economy cabin", exact: true }); await form.getByLabel("Price (EGP)").fill("3000.125"); await form.getByRole("button", { name: "Save cabin" }).click();
      await form.waitFor({ state: "hidden" }); assert.deepEqual(mutations()[0].body, { price: 3000.125 });
      assert.equal(mutations().some((call) => call.path.includes("booking")), false);
    });
    await t.test("schedule editing omits immutable fields and historical booking rejection is shown even with zero current seats", async () => {
      reset(); flights[0].cabins[0].bookedSeats = 0; flights[0].cabins[0].heldSeats = 0; await open(); await card().getByRole("button", { name: "Edit flight", exact: true }).click();
      const form = card().getByRole("form", { name: "Edit flight SA1", exact: true }); assert.equal(await form.getByLabel("Flight number").isDisabled(), true);
      await form.getByLabel("Departure airport").selectOption("JFK"); await form.getByLabel("Departure local date and time").fill("2099-01-15T01:00");
      mutationError = { status: 409, body: { message: "Airports cannot change after any booking (FLT-05)" } }; await form.getByRole("button", { name: "Save schedule" }).click(); await form.getByText("Airports cannot change after any booking (FLT-05)", { exact: true }).waitFor();
      assert.deepEqual(mutations()[0].body, { departureAirport: "JFK", departureLocal: "2099-01-15T01:00" });
      mutationError = null; await form.getByLabel("Departure airport").selectOption("CAI"); await form.getByLabel("Departure local date and time").fill("2099-01-15T10:00"); await form.getByLabel("Arrival local date and time").fill("2099-01-15T15:00"); await form.getByRole("button", { name: "Save schedule" }).click(); await form.waitFor({ state: "hidden" });
      assert.deepEqual(mutations().at(-1).body, { arrivalLocal: "2099-01-15T15:00+04:00" });
    });
    await t.test("ownership changes, invalid/missing IDs and lifecycle conflicts are backend errors, never bypassed", async () => {
      for (const [status, message] of [[403, "You can only manage your assigned airline"], [400, "Invalid id"], [404, "Flight not found"], [409, "Flight has departed (FLT-30)"], [409, "Only Scheduled flights can be changed"]]) {
        reset(); await open(); await card().getByRole("button", { name: "Edit flight", exact: true }).click(); const form = card().getByRole("form", { name: "Edit flight SA1", exact: true }); await form.getByLabel("Arrival local date and time").fill("2099-01-15T15:00");
        mutationError = { status, body: { message } }; await form.getByRole("button", { name: "Save schedule" }).click(); await form.getByText(message, { exact: true }).waitFor(); assert.equal(mutations().length, 1);
      }
    });
    await t.test("cancellation needs explicit confirmation, dismissing does nothing, rapid confirm sends one exact payload", async () => {
      reset(); await open(); assert.equal(mutations().length, 0); await card().getByRole("button", { name: "Cancel flight", exact: true }).click();
      const dialog = page.getByRole("dialog"); await dialog.waitFor(); assert.match(await dialog.innerText(), /full refunds/); assert.match(await dialog.innerText(), /pending seat holds/); assert.match(await dialog.innerText(), /passengers will be notified/);
      await dialog.getByRole("button", { name: "Keep flight" }).click(); assert.equal(mutations().length, 0);
      await card().getByRole("button", { name: "Cancel flight", exact: true }).click(); await page.keyboard.press("Escape"); assert.equal(mutations().length, 0);
      await card().getByRole("button", { name: "Cancel flight", exact: true }).click(); mutationDelay = 350;
      await dialog.getByRole("button", { name: "Confirm cancellation" }).evaluate((button) => { button.click(); button.click(); });
      await dialog.waitFor({ state: "hidden" }); await card().getByText("Cancelled", { exact: true }).waitFor();
      assert.deepEqual(mutations().map((call) => ({ path: call.path, body: call.body })), [{ path: `/api/flights/${id(1)}/cancel`, body: { confirmed: true } }]);
      assert.equal(await card().getByRole("button", { name: "Edit flight", exact: true }).count(), 0); mutationDelay = 0;
      await page.getByText(/Their completion is not reported by this response/).waitFor();
    });
    await t.test("cancellation failure remains visible and never reports refund completion", async () => {
      reset(); await open(); mutationError = { status: 409, body: { message: "Flight changed concurrently; reload and retry" } }; await card().getByRole("button", { name: "Cancel flight", exact: true }).click(); await page.getByRole("dialog").getByRole("button", { name: "Confirm cancellation" }).click();
      await page.getByRole("dialog").getByText(/Flight changed concurrently; reload and retry/).waitFor(); await page.getByRole("dialog").getByRole("button", { name: "Keep flight" }).click(); assert.equal(mutations().length, 1);
    });
    await t.test("missing airport reference falls back explicitly to UTC", async () => {
      reset(); flights[0].origin = null; flights[0].departureLocal = null; await open(); await card().getByText("Airport reference unavailable; UTC shown", { exact: true }).waitFor(); assert.match(await card().innerText(), /08:00/);
    });
    await t.test("responsive list, creation, cabin editing and confirmation at 375, 768 and 1280 pixels", async () => {
      reset(); await open(); await mkdir(".next/pr7-screenshots", { recursive: true });
      for (const width of [375, 768, 1280]) {
        await page.setViewportSize({ width, height: 900 });
        const overflow = async () => {
          await page.evaluate(() => { document.activeElement?.blur(); window.scrollTo(0, 0); });
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `overflow at ${width}`);
        };
        await overflow(); await page.screenshot({ path: `.next/pr7-screenshots/list-${width}.png`, fullPage: true });
        const form = await beginCreate(); await fillFlight(form); await overflow(); await page.screenshot({ path: `.next/pr7-screenshots/create-${width}.png`, fullPage: true }); await form.getByRole("button", { name: "Close form" }).click();
        await card().getByRole("button", { name: "Manage cabins", exact: true }).click(); await card().getByRole("button", { name: "Edit Economy", exact: true }).click(); await overflow(); await page.screenshot({ path: `.next/pr7-screenshots/cabin-${width}.png`, fullPage: true }); await card().getByRole("form").getByRole("button", { name: "Close cabin form" }).click(); await card().getByRole("button", { name: "Hide cabin management" }).click();
        await card().getByRole("button", { name: "Cancel flight", exact: true }).click(); await page.getByRole("dialog").waitFor(); await overflow(); await page.screenshot({ path: `.next/pr7-screenshots/cancel-${width}.png` }); await page.getByRole("dialog").getByRole("button", { name: "Keep flight" }).click();
      }
      assert.equal(mutations().length, 0);
    });
    await t.test("no browser runtime errors", () => assert.deepEqual(errors, []));
  } finally {
    await context?.close(); await browser?.close(); if (frontend) await stop(frontend); await app.close(); await stop(backend);
  }
});
