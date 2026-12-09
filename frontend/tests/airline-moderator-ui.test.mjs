import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { test } from "node:test";
import next from "next";

// Uses an existing Playwright installation; no project dependency or download is needed.
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const listen = (server) => new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server.address().port)));
const stop = async (server) => { server.closeAllConnections(); await new Promise((resolve) => server.close(resolve)); };
const id = "64b000000000000000000001";
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aN1sAAAAASUVORK5CYII=", "base64");
const fixture = () => ({ _id: id, name: "Synthetic Air", code: "SA", logoUrl: "/api/uploads/files/current.png", currency: "EGP", status: "active", policy: { airlineId: id, extraBagPrice: 250, maxExtraBags: 2, cancellationTiers: [{ daysBefore: 0, refundPercentage: 0 }, { daysBefore: 7, refundPercentage: 100 }] } });

test("airline moderator production SSR and interactive forms against isolated HTTP stubs", { timeout: 240000 }, async (t) => {
  let airline, mode, mutationError, uploadError, delay, readDelay, failReadAfterWrite, readFailure, authoritativeName;
  const calls = [];
  function reset() {
    airline = fixture(); mode = "airline_moderator"; mutationError = null; uploadError = false;
    delay = 0; readDelay = 0; failReadAfterWrite = false; readFailure = false; authoritativeName = null; calls.length = 0;
  }
  reset();
  const json = (res, status, body) => { res.writeHead(status, { "Content-Type": "application/json" }); res.end(JSON.stringify(body)); };
  const handler = async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    const path = url.pathname;
    if (path.startsWith("/api/uploads/files/")) {
      if (path.endsWith("broken.png")) { res.writeHead(404).end(); return; }
      res.writeHead(200, { "Content-Type": "image/png" }).end(png); return;
    }
    // Record only fixture method/path/body, never cookies, authorization headers or credentials.
    const record = { method: req.method, path };
    calls.push(record);
    if (path === "/api/auth/refresh") return json(res, 401, { code: "SESSION_EXPIRED", message: "Synthetic session ended" });
    if (path === "/api/auth/me") {
      if (["guest", "expired"].includes(mode)) return json(res, 401, { code: "SESSION_EXPIRED", message: "Synthetic session ended" });
      if (["suspended", "account-deactivated"].includes(mode)) return json(res, 403, { code: mode === "suspended" ? "ACCOUNT_SUSPENDED" : "ACCOUNT_DEACTIVATED", message: "Synthetic account restricted" });
      return json(res, 200, { id: "synthetic-moderator", name: "Synthetic Moderator", email: "moderator@example.invalid", role: ["user", "admin", "hotel_moderator"].includes(mode) ? mode : "airline_moderator", status: "active", mustChangePassword: mode === "forced", emailVerified: true });
    }
    if (path === "/api/notifications") return json(res, 200, { items: [], meta: { page: 1, pageSize: 10, totalItems: 0, totalPages: 0 } });
    if (path === "/api/airlines/mine") {
      if (readDelay) await new Promise((resolve) => setTimeout(resolve, readDelay));
      if (mode === "missing-assignment") return json(res, 403, { code: "NOT_ASSIGNED_PROVIDER", message: "No airline is assigned to this moderator" });
      if (readFailure || mode === "error") return json(res, 503, { message: "Synthetic backend unavailable" });
      if (mode === "missing-airline") return json(res, 404, { message: "Airline not found" });
      if (mode === "read-expired") { mode = "expired"; return json(res, 401, { code: "SESSION_EXPIRED", message: "Synthetic session ended" }); }
      if (mode === "read-forced") { mode = "forced"; return json(res, 403, { code: "PASSWORD_CHANGE_REQUIRED", message: "Change your password" }); }
      return json(res, 200, airline);
    }
    if (req.method === "POST" && path === "/api/uploads") {
      const buffers = []; for await (const chunk of req) buffers.push(chunk);
      record.multipart = Buffer.concat(buffers).toString("latin1");
      if (uploadError) return json(res, 503, { message: "Synthetic upload failed" });
      if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
      return json(res, 201, { id: "synthetic-owned-asset", url: "/api/uploads/files/replacement.png", mimeType: "image/png", size: png.length });
    }
    if (["PATCH", "PUT"].includes(req.method)) {
      let text = ""; for await (const chunk of req) text += chunk;
      record.body = JSON.parse(text);
      if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
      if (mutationError) {
        if (mutationError.status === 401) mode = "expired";
        if (mutationError.body.code === "PASSWORD_CHANGE_REQUIRED") mode = "forced";
        return json(res, mutationError.status, mutationError.body);
      }
      const body = record.body;
      if (path === `/api/airlines/${id}` && req.method === "PATCH") {
        for (const key of ["name", "code"]) if (key in body) airline[key] = body[key];
        if (body.logoAssetId) airline.logoUrl = "/api/uploads/files/replacement.png";
        if (authoritativeName) airline.name = authoritativeName;
      } else if (path === `/api/airlines/${id}/baggage-policy`) {
        airline.policy ??= { airlineId: id, extraBagPrice: null, maxExtraBags: 0, cancellationTiers: [] };
        Object.assign(airline.policy, body);
      } else if (path === `/api/airlines/${id}/cancellation-policy`) {
        airline.policy ??= { airlineId: id, extraBagPrice: null, maxExtraBags: 0, cancellationTiers: [] };
        airline.policy.cancellationTiers = [...body.tiers].sort((a, b) => b.daysBefore - a.daysBefore);
      } else return json(res, 404, { message: "Unexpected mutation URL" });
      if (failReadAfterWrite) readFailure = true;
      // Deliberately stale response: the form must use its subsequent authoritative /mine read.
      return json(res, 200, { name: "Do not use this mutation response" });
    }
    return json(res, 404, { message: "Only isolated fixture endpoints are available" });
  };
  const backend = createServer((req, res) => { handler(req, res).catch((e) => json(res, 500, { message: e.message })); });
  const backendPort = await listen(backend);
  process.env.API_URL = `http://127.0.0.1:${backendPort}`;
  const app = next({ dev: false, dir: process.cwd() });
  let frontend, browser, context, page;
  try {
    await app.prepare();
    // Capture /api before Next's build-time rewrite, so NO browser request can reach the live backend.
    frontend = createServer((req, res) => req.url.startsWith("/api/") ? void handler(req, res).catch((e) => json(res, 500, { message: e.message })) : app.getRequestHandler()(req, res));
    const port = await listen(frontend);
    const origin = `http://127.0.0.1:${port}`;
    browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH } : {}) });
    context = await browser.newContext();
    context.setDefaultTimeout(5000);
    await context.route("**/*", (route) => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    page = await context.newPage();
    const visible = async (text) => page.getByText(text, { exact: true }).waitFor({ state: "visible" });
    const input = (label) => page.getByRole(["Days before departure", "Refund percentage (%)", "Price per extra bag (EGP)", "Maximum extra bags per passenger"].includes(label) ? "spinbutton" : "textbox", { name: label, exact: true });
    const button = (name) => page.getByRole("button", { name, exact: true });
    const writes = () => calls.filter((call) => ["PATCH", "PUT"].includes(call.method));
    const open = async ({ guest = false, query = "" } = {}) => {
      await context.clearCookies();
      // Synthetic fixture marker only, not a real session or token; the stub never parses it.
      if (!guest) await context.addCookies([{ name: "access_token", value: "synthetic-fixture-marker", url: origin, httpOnly: true }]);
      await page.goto(`${origin}/moderator/airline${query}`, { waitUntil: "domcontentloaded" });
      await page.locator("next-route-announcer").waitFor({ state: "attached" });
      // Next may keep background prefetch requests open; networkidle is not page readiness.
      if (["guest", "expired", "read-expired"].includes(mode)) await page.waitForURL("**/login?**");
      if (["forced", "read-forced"].includes(mode)) await page.waitForURL("**/change-password");
      if (["user", "admin", "hotel_moderator"].includes(mode)) await page.waitForURL("**/forbidden");
    };
    const fresh = async () => { reset(); await open(); };
    const saveProfile = async () => { await button("Save profile").click(); await visible("Airline profile saved. Latest saved values loaded."); };

    await t.test("SSR renders assigned profile and policies without writes or URL-selected provider", async () => {
      await open({ query: "?airlineId=another-provider" });
      assert.equal(await input("Airline name").inputValue(), "Synthetic Air");
      assert.equal(await input("Days before departure").first().inputValue(), "7");
      assert.equal(await input("Price per extra bag (EGP)").inputValue(), "250");
      assert.ok(await page.getByRole("img", { name: "Synthetic Air current logo" }).isVisible());
      assert.equal(writes().length, 0);
      assert.ok(calls.some((call) => call.path === "/api/airlines/mine"));
      const response = await context.request.get(`${origin}/moderator/airline`);
      const html = (await response.text()).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");
      assert.match(html, /value="Synthetic Air"/);
      assert.match(html, /Platform currency:/);
    });
    await t.test("slow initial read shows a route loading state without creating policies", async () => {
      reset(); readDelay = 1500;
      await page.goto(`${origin}/moderator/airline`, { waitUntil: "commit" });
      await visible("Loading your airline...");
      await input("Airline name").waitFor();
      assert.equal(writes().length, 0);
    });
    await t.test("guest login return, expired sessions and unauthorized roles", async () => {
      reset(); mode = "guest"; await open({ guest: true });
      assert.equal(new URL(page.url()).pathname, "/login");
      assert.equal(new URL(page.url()).searchParams.get("returnTo"), "/moderator/airline");
      for (const role of ["user", "admin", "hotel_moderator"]) {
        reset(); mode = role; await open();
        assert.equal(new URL(page.url()).pathname, "/forbidden");
        assert.equal(await page.getByRole("form", { name: "Airline profile", exact: true }).count(), 0);
        assert.equal(calls.filter((call) => call.path === "/api/airlines/mine").length, 0);
      }
      reset(); mode = "expired"; await open();
      assert.equal(new URL(page.url()).pathname, "/login");
    });
    await t.test("forced password change and restricted accounts expose no management form", async () => {
      for (const value of ["forced", "suspended", "account-deactivated"]) {
        reset(); mode = value; await open();
        if (value.startsWith("forced")) assert.equal(new URL(page.url()).pathname, "/change-password");
        assert.equal(await page.getByRole("form", { name: "Airline profile", exact: true }).count(), 0);
      }
    });
    await t.test("read-time expired session and forced password redirects are preserved", async () => {
      reset(); mode = "read-expired"; await open();
      assert.equal(new URL(page.url()).pathname, "/login");
      reset(); mode = "read-forced"; await open();
      assert.equal(new URL(page.url()).pathname, "/change-password");
    });
    await t.test("missing assignment, missing airline, API errors and retry", async () => {
      // auth/me stays a moderator; only the /mine read is varied.
      for (const value of ["missing-assignment", "missing-airline", "error"]) {
        reset(); mode = value;
        await open();
        await visible("Could not load your airline");
        assert.equal(await page.getByRole("form", { name: "Airline profile", exact: true }).count(), 0);
        mode = "airline_moderator"; readFailure = false;
        await page.getByRole("link", { name: "Try again", exact: true }).click();
        await input("Airline name").waitFor();
      }
    });
    await t.test("missing policies stay unconfigured until an explicit save", async () => {
      reset(); airline.policy = null; airline.logoUrl = null; await open();
      await visible("No airline policies are configured. Nothing is created until you save a policy.");
      await visible("No logo");
      assert.equal(await input("Price per extra bag (EGP)").inputValue(), "");
      assert.equal(await input("Maximum extra bags per passenger").inputValue(), "");
      assert.equal(await input("Days before departure").count(), 0);
      assert.equal(writes().length, 0);
    });
    await t.test("first baggage save updates policy existence without discarding cancellation drafts", async () => {
      reset(); airline.policy = null; await open();
      await button("Add tier").click(); await input("Days before departure").fill("12");
      await input("Price per extra bag (EGP)").fill("200"); await input("Maximum extra bags per passenger").fill("0");
      await button("Save baggage policy").click(); await visible("Extra baggage policy saved. Latest saved values loaded.");
      assert.equal(await input("Days before departure").inputValue(), "12");
      assert.equal(await page.getByText("Cancellation policy is not configured. No default tiers have been added.", { exact: true }).count(), 0);
      assert.equal(airline.policy.maxExtraBags, 0);
    });
    await t.test("existing empty and partial policies preserve zero and are distinguishable from null", async () => {
      reset(); airline.policy.extraBagPrice = null; airline.policy.maxExtraBags = 0; airline.policy.cancellationTiers = []; await open();
      assert.equal(await input("Price per extra bag (EGP)").inputValue(), "");
      assert.equal(await input("Maximum extra bags per passenger").inputValue(), "0");
      assert.ok((await page.locator("main").innerText()).includes("No cancellation tiers are stored."));
      assert.equal(await page.getByText("No airline policies are configured. Nothing is created until you save a policy.", { exact: true }).count(), 0);
      assert.equal(writes().length, 0);
    });
    await t.test("deactivated provider remains readable/editable and status is never submitted", async () => {
      reset(); airline.status = "deactivated"; await open();
      assert.ok((await page.locator("main").innerText()).includes("only an administrator can reactivate it"));
      await input("Airline name").fill("Edited deactivated airline"); await saveProfile();
      assert.deepEqual(writes().at(-1), { method: "PATCH", path: `/api/airlines/${id}`, body: { name: "Edited deactivated airline" } });
    });
    await t.test("legacy stored currency is shown honestly and the existing baggage currency restriction is respected", async () => {
      reset(); airline.currency = "USD"; await open();
      assert.ok((await page.locator("main").innerText()).includes("Stored airline currency: USD"));
      assert.ok(await button("Save baggage policy").isDisabled());
      await input("Airline name").fill("Legacy profile edit"); assert.ok(await button("Save profile").isEnabled());
      assert.equal(writes().length, 0);
    });
    await t.test("profile validates blank fields and backend conflicts inline", async () => {
      await fresh(); await input("Airline name").fill(" "); await input("Airline code").fill(" ");
      await button("Save profile").click(); await visible("Enter an airline name."); await visible("Enter an airline code.");
      assert.equal(writes().length, 0);
      await input("Airline name").fill("New Airline"); await input("Airline code").fill("NX");
      mutationError = { status: 409, body: { message: "Code already exists", details: [{ field: "code", messages: ["Choose a unique code."] }] } };
      await button("Save profile").click(); await visible("Code already exists"); await visible("Choose a unique code.");
      assert.equal(await input("Airline name").inputValue(), "New Airline");
    });
    await t.test("profile submits only changed fields to assigned URL and re-reads authoritative values", async () => {
      await fresh(); authoritativeName = "Authoritative saved name";
      await input("Airline name").fill("Typed name"); await input("Airline code").fill(" nx "); await saveProfile();
      assert.deepEqual(writes().at(-1), { method: "PATCH", path: `/api/airlines/${id}`, body: { name: "Typed name", code: "NX" } });
      assert.equal(await input("Airline name").inputValue(), "Authoritative saved name");
      assert.equal(await input("Airline code").inputValue(), "NX");
      assert.ok(await button("Save profile").isDisabled());
    });
    await t.test("pending save blocks rapid duplicate submissions", async () => {
      await fresh(); delay = 400;
      await input("Airline name").fill("One save");
      await page.getByRole("form", { name: "Airline profile", exact: true }).evaluate((form) => { form.requestSubmit(); form.requestSubmit(); form.requestSubmit(); });
      await page.waitForFunction(() => document.querySelector('input[maxlength="100"]').matches(":disabled"));
      assert.ok(await button("Save profile").isDisabled());
      await visible("Airline profile saved. Latest saved values loaded.");
      assert.equal(writes().length, 1);
    });
    await t.test("successful write with failed refresh retries only the read", async () => {
      await fresh(); failReadAfterWrite = true;
      await input("Airline name").fill("Saved once"); await button("Save profile").click();
      await button("Reload saved values").waitFor();
      assert.ok((await page.locator("main").innerText()).includes("The save succeeded"));
      assert.ok(await button("Save profile").isDisabled());
      readFailure = false; await button("Reload saved values").click();
      await visible("Airline profile saved. Latest saved values loaded.");
      assert.equal(writes().length, 1);
    });
    await t.test("mutation session expiry and forced password change use the shared navigation helpers", async () => {
      for (const failure of [{ status: 401, body: { code: "SESSION_EXPIRED", message: "Synthetic session ended" } }, { status: 403, body: { code: "PASSWORD_CHANGE_REQUIRED", message: "Change your password" } }]) {
        await fresh(); mutationError = failure;
        await input("Airline name").fill("Attempt after session change"); await button("Save profile").click();
        await page.waitForURL(failure.status === 401 ? "**/login?**" : "**/change-password");
        assert.equal(writes().length, 1);
      }
    });
    await t.test("broken logo fallback and invalid files do not upload", async () => {
      reset(); airline.logoUrl = "/api/uploads/files/broken.png"; await open(); await visible("Logo unavailable");
      await page.locator('input[type="file"]').setInputFiles({ name: "bad.svg", mimeType: "image/svg+xml", buffer: Buffer.from("<svg/>") });
      await visible("Choose a JPG or PNG image.");
      await page.locator('input[type="file"]').setInputFiles({ name: "huge.png", mimeType: "image/png", buffer: Buffer.alloc(5 * 1024 * 1024 + 1) });
      await visible("Images must be 5 MB or smaller.");
      assert.equal(calls.filter((call) => call.path === "/api/uploads").length, 0);
    });
    await t.test("upload failure, valid multipart upload, pending state and asset-only PATCH", async () => {
      await fresh(); uploadError = true;
      const file = { name: "logo.png", mimeType: "image/png", buffer: png };
      await page.locator('input[type="file"]').setInputFiles(file); await visible("Synthetic upload failed");
      uploadError = false; delay = 400;
      await page.locator('input[type="file"]').setInputFiles(file); await visible("Uploading logo...");
      assert.ok(await button("Save profile").isDisabled());
      await visible("Replacement uploaded. Save the profile to use it.");
      assert.ok(calls.filter((call) => call.path === "/api/uploads").at(-1).multipart.includes('name="file"'));
      await saveProfile();
      assert.deepEqual(writes().at(-1).body, { logoAssetId: "synthetic-owned-asset" });
      assert.equal(await page.getByRole("img", { name: "Synthetic Air current logo" }).getAttribute("src"), "/api/uploads/files/replacement.png");
    });
    await t.test("profile failure after upload retains the asset for retry without uploading again", async () => {
      await fresh(); await page.locator('input[type="file"]').setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: png });
      await visible("Replacement uploaded. Save the profile to use it.");
      mutationError = { status: 503, body: { message: "Synthetic profile save failed" } };
      await button("Save profile").click(); await visible("Synthetic profile save failed");
      assert.ok(await page.getByRole("img", { name: "Uploaded replacement logo" }).isVisible());
      assert.ok((await page.locator("main").innerText()).includes("image may already be attached"));
      mutationError = null; await saveProfile();
      assert.equal(calls.filter((call) => call.path === "/api/uploads").length, 1);
      assert.deepEqual(writes().map((call) => call.body.logoAssetId), ["synthetic-owned-asset", "synthetic-owned-asset"]);
    });
    await t.test("baggage rejects invalid values and accepts exact EGP payload with zero maximum", async () => {
      await fresh(); await input("Price per extra bag (EGP)").fill("-1"); await input("Maximum extra bags per passenger").fill("1.5");
      await button("Save baggage policy").click(); await visible("Enter a positive, finite price."); await visible("Enter a whole number of zero or more.");
      assert.equal(writes().length, 0);
      await input("Price per extra bag (EGP)").fill("300.125"); await input("Maximum extra bags per passenger").fill("0");
      await button("Save baggage policy").click(); await visible("Extra baggage policy saved. Latest saved values loaded.");
      assert.deepEqual(writes().at(-1), { method: "PUT", path: `/api/airlines/${id}/baggage-policy`, body: { extraBagPrice: 300.125, maxExtraBags: 0 } });
      assert.equal(await input("Maximum extra bags per passenger").inputValue(), "0");
    });
    await t.test("cancellation add/remove, duplicate thresholds and invalid numeric fields", async () => {
      await fresh(); await button("Add tier").click();
      assert.equal(await input("Days before departure").count(), 3);
      await input("Days before departure").nth(2).fill("7"); await input("Refund percentage (%)").nth(2).fill("101");
      await button("Save cancellation policy").click();
      assert.equal(await page.getByText("Each day threshold must be unique.", { exact: true }).count(), 2);
      await visible("Enter a percentage from 0 to 100."); assert.equal(writes().length, 0);
      await input("Days before departure").nth(2).fill("-0.5"); await button("Save cancellation policy").click();
      await visible("Enter a whole number of zero or more.");
      await button("Remove tier 3").click(); assert.equal(await input("Days before departure").count(), 2);
    });
    await t.test("cancellation maps writes to tiers, accepts endpoints and refreshes sorted authoritative data", async () => {
      await fresh(); await input("Days before departure").first().fill("10");
      await button("Save cancellation policy").click(); await visible("Cancellation policy saved. Latest saved values loaded.");
      assert.deepEqual(writes().at(-1), { method: "PUT", path: `/api/airlines/${id}/cancellation-policy`, body: { tiers: [{ daysBefore: 10, refundPercentage: 100 }, { daysBefore: 0, refundPercentage: 0 }] } });
      await button("Remove tier 2").click(); await button("Remove tier 1").click();
      await button("Save cancellation policy").click();
      await page.waitForFunction(() => document.querySelector('form[aria-label="Cancellation policy"]').textContent.includes("No cancellation tiers are stored."));
      assert.deepEqual(writes().at(-1).body, { tiers: [] });
      assert.equal(airline.policy.cancellationTiers.length, 0);
    });
    await t.test("saving any section preserves unrelated unsaved drafts", async () => {
      await fresh();
      await input("Airline name").fill("Unsaved profile draft");
      await input("Price per extra bag (EGP)").fill("999");
      await input("Refund percentage (%)").first().fill("66");
      await button("Save cancellation policy").click(); await visible("Cancellation policy saved. Latest saved values loaded.");
      assert.equal(await input("Airline name").inputValue(), "Unsaved profile draft");
      assert.equal(await input("Price per extra bag (EGP)").inputValue(), "999");
      await saveProfile();
      assert.equal(await input("Price per extra bag (EGP)").inputValue(), "999");
      await input("Days before departure").first().fill("22");
      await button("Save baggage policy").click(); await visible("Extra baggage policy saved. Latest saved values loaded.");
      assert.equal(await input("Days before departure").first().inputValue(), "22");
    });
    await t.test("375/768/1280 layouts fit and expose labelled keyboard-accessible fields", async () => {
      await fresh(); await mkdir(".next/airline-pr6", { recursive: true });
      for (const width of [375, 768, 1280]) {
        await page.setViewportSize({ width, height: 1000 });
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, `overflow at ${width}px`);
        await page.screenshot({ path: `.next/airline-pr6/${width}.png`, fullPage: true });
        assert.ok(await input("Airline name").isVisible());
        assert.ok(await button("Add tier").isVisible());
      }
      await input("Airline name").focus(); await page.keyboard.press("Tab"); assert.ok(await input("Airline code").evaluate((el) => el === document.activeElement));
    });
  } finally {
    await context?.close(); await browser?.close();
    if (frontend) await stop(frontend);
    await app.close(); await stop(backend);
  }
});
