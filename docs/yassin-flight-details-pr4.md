# Yassin - PR 4: public flight details

Implemented on 5 December 2026. Scope: standalone FLT-17 details, without merging, cherry-picking or copying PR 3. No booking, payment, refund, itinerary or backend implementation was modified. No dependencies were installed.

## Preflight and sources

- Branch: `feature/FLT-17-flight-details-ui`.
- HEAD, local `origin/develop`, and remote `refs/heads/develop` all matched `f7d70f6e35c7d3db179c34894a70e55ed4a5b1f7`. Remote verified with read-only `git -c http.proxy= ls-remote origin refs/heads/develop` (the default proxy was unavailable).
- Initial working tree was clean. No branch switching, reset, rebase, staging, commit, push or PR creation.
- Read `AI_RULES.md`, `frontend/AGENTS.md`, `frontend/README.md`, installed Next 16.4.6 page/metadata/loading/not-found/error documentation, both work splits, the project PDF's rendering/AI sections, and the official requirements workbook.
- Milestone 1 assigns Yassin flight catalogue/search; Milestone 2 v3 assigns public search and flight requirements FLT-01..17/30. The attached documents were reference material; the pasted PR 4 request defined the task and restrictions.
- Read-only PR 3 inspection: `origin/feature/FLT-11-flight-search-ui`, its documentation, `flight-result-card.tsx` and `flight-search-results.tsx`. Those files remain absent from this branch and were not copied or modified.

## Requirement coverage

Exact primary wording from `docs/requirements/Final_ SP1_Reviewed_Requirements.xlsx`, Mandatory:

| ID / row | Wording | Implemented coverage and limits |
| --- | --- | --- |
| FLT-17 / 28 | The system shall provide a flight details page showing airline, flight number, airports, local departure and arrival times, duration, each cabin category with price, seats remaining and baggage allowance, and the airline's cancellation policy. | Public dynamic SSR page displays the supplied catalogue, cabin and policy fields; tested with isolated production HTTP responses. Current live rendering could not be verified because the local backend was stopped. |
| FLT-30 / 96 | Flights shall have a status of Scheduled, Cancelled or Departed. A flight becomes Departed once its departure time has passed; only Scheduled flights are searchable, editable or bookable. | Displays backend status; blocks Cancelled, Departed and already-past Scheduled departures, including while the page stays open. No frontend status mutation; backend remains authoritative. Search/edit behavior is outside this PR. |
| GEN-06 / 90 | The system shall show flight times in each airport's local time zone. | Shared `formatDateTime` receives each airport's own zone and the backend UTC instant. Tested different zones and next-day arrival. |
| PAY-04 / 98 | All flight and hotel prices, payments and refunds shall use a single platform currency. | Existing backend configuration is EGP. Shared `formatMoney` displays supplied cabin/policy amounts with `airline.currency`; booking is blocked if it is not EGP. No currency conversion or payable-total calculation. |

Additional scoped coverage:

- GEN-02 (Mandatory row 86): inline traveller-count and cabin feedback, 1-9 total travellers matching the existing booking route, invalid/repeated context rejected. Backend validation remains authoritative (GEN-13, row 100).
- GEN-04 (88): friendly missing-flight and no-cabin states. GEN-16 (104): loading boundary, safe API failure/retry, sold-out/unavailable feedback, browser expiry feedback and responsive layouts.
- GEN-14/15/17 (102/103/105): shared Container, PageHeader, Card, Button/ButtonLink, Badge, TextField and feedback components; grouped profile/cabins/baggage/cancellation sections and return-to-search links. Browser checked at 375/768/1280 pixels, without horizontal overflow; screenshots reviewed. This is not an exhaustive accessibility or cross-browser certification.
- FLT-09 (24): supplied cancellation tiers shown in descending threshold order, with the workbook's highest-applicable-threshold explanation. No refund calculation or cancellation action.
- BON-02 is **Bonus**, row 12: "The system shall allow a registered user to save hotels and public itineraries to a favourites list and view it." It does not include flights. Both `FavouriteButtonProps.type` and backend `FavouriteType` permit only `hotel` and `itinerary`. Therefore no flight FavouriteButton is rendered, no cast bypasses its contract, and no new favourites implementation was created. Adding flight support would require Youssef's coordinated backend/shared-component extension and is outside this task. Existing guest return behavior and traveller-only controls remain unchanged.

## Actual public API contract

`GET /api/flights/:id` is `@Public()` and uses `ParseObjectIdPipe`. `FlightsService.details()` returns the flight document augmented with:

| Data | Actual response fields |
| --- | --- |
| Flight | `_id`, `airlineId`, `flightNumber`, `departureAirport`, `arrivalAirport`, UTC `departureTime`/`arrivalTime`, origin-local `departureDate`, `status`; the spread document can contain internal catalogue counters/timestamps, which are not displayed. |
| Airline | `airline: { _id, name, code, logoUrl: string or null, currency, status }`. Active-provider/currency checks run on the backend. |
| Airports | `origin` / `destination`: `{ _id, iataCode, name, cityId, countryCode, timeZone }`. City identifiers are humanized for display alongside country codes; the API does not provide full city/country display names. |
| Times | `departureLocal`, `arrivalLocal` are offset-free display strings; `durationMinutes` is the server's UTC interval. The local strings are never parsed as instants. |
| Cabins | `cabins[]`: `_id`, `flightId`, `cabinClass`, `seatCount`, `bookedSeats`, `heldSeats`, `price`, `freeBaggage`, `maxBagWeightKg`, `seatsRemaining`. The server computes remaining inventory after booked and held seats; the page consumes `seatsRemaining` directly. |
| Policy | `policy` is null or `{ airlineId, extraBagPrice: number or null, maxExtraBags, cancellationTiers: [{ daysBefore, refundPercentage }] }`. Missing optional values show "Not provided" / "No cancellation tiers provided"; zero limits and zero allowances are preserved. |

Cabin currency comes from `airline.currency`, not a fabricated cabin field. There are no supplied seat maps, terminals, gates, amenities, meals or fare conditions to invent. A missing, rejected or broken logo uses the airline code; even image failures before hydration are handled.

The existing details/search service calls `markDeparted()` internally. This PR adds no backend/database writes and does not start that service or run seed scripts. Live GET attempts failed before connecting; production tests use memory-only HTTP responses.

Malformed IDs are rejected before calling the API. Backend 400/404 produces `notFound()` and a noindex flight boundary. Next.js loading/streaming can return HTTP 200 after headers have been sent and deliver the not-found boundary for hydration; tests verify its response payload and visible browser UI rather than falsely promising HTTP 404 for every streamed request. Other HTTP/network failures show a fixed safe message and a query-preserving retry, without exposing backend error bodies. The existing root error boundary remains available for unexpected rendering failures.

## Details URL/query contract

Public URL: `/flights/{24-hex-flightId}`. Metadata has a flight-specific title and description. `dynamic = "force-dynamic"` plus `serverFetch(..., { auth: false, cache: "no-store" })` fetches fresh public inventory without forwarding visitor cookies. Request-scoped React `cache` shares the result between metadata and page, not across visitors. No guessed canonical deployment hostname is emitted.

| Parameter | Behavior |
| --- | --- |
| `cabin` | Optional exact class: Economy, Premium Economy, Business, First. Preselects that cabin only; a missing or sold-out class cannot continue. Without a preference the visitor must choose. |
| `passengers` | Optional single digit 1-9, default 1; includes infants. Invalid or repeated values show an inline error and block booking until corrected. |
| `returnTo` | Optional encoded relative `/flights?...` search URL. Only the exact same-site flight-search pathname is accepted; external URLs and other destinations fall back to `/flights`. Preserves supplied search criteria/page in the back link. It does not restore PR 3's in-memory selections. |
| `returnId`, `outboundId`, `returnDate` | Presence, even blank/malformed, marks return-trip context and blocks one-way booking. These are context indicators, not validated round-trip booking support. |
| `tripType` | Optional `one-way` or `round-trip`; round-trip blocks booking here; other/repeated values block continuation with feedback. Return-trip indicators inside `returnTo` also block continuation. |

Repeated recognized parameters are rejected instead of selecting their first value. Other parameters are not interpreted or forwarded to booking. Exact adult/child/infant composition is not supported by this details route or the current booking URL. Query preferences are applied again when navigating to a different flight/context; prior client selections cannot override new URL preferences.

## Time zones, availability and navigation

GEN-06: `departureTime` is formatted in `origin.timeZone`, `arrivalTime` in `destination.timeZone`, with full local dates and explicit IANA zone labels. Offset-free timestamps and missing/invalid zones display "Local time unavailable" rather than falling back to browser/host local time. The supplied duration is formatted with shared `formatDuration`.

An eligible one-way selection uses the unchanged helper:

```text
routes.bookFlight(flight._id, { cabin: cabin.cabinClass, passengers: Number(passengers) })
/flights/{id}/book?cabin=Economy&passengers=4
```

Booking requires Scheduled status, a future offset-qualified departure, verified EGP currency, a supported cabin with a valid backend fare and positive integer remaining seats, and a valid traveller count. No cabins, zero seats, unknown availability, cancelled/departed flights and ambiguous round-trip context have disabled controls and no booking anchor. An expiry timer also disables booking when departure passes while viewing the page.

Four travellers are not treated as four required seats: infants may be included. The UI deliberately does not compare the traveller count to remaining seats or calculate fares/totals. Dates of birth, passenger classification, eligibility, authoritative inventory and payable prices belong to Omar's existing summary/hold flow. No booking/hold/payment/refund request is made by this page or its tests.

The current booking page accepts `cabin`, total `passengers`, and optional `returnId`; one cabin applies to both segments. It cannot enforce an exact searched adult/child/infant composition. Existing booking layout/proxy retains role checks and login/refresh return behavior, including the complete query string. Actual one-way/round-trip/legacy parser tests and guest redirect checks pass; authenticated end-to-end booking is unverified and was not submitted.

Nour's unchanged `routes.flight(flight.flightId)` links in `frontend/src/app/itineraries/(mine)/_components/suggestions.tsx` now resolve to this public page. Her implementation was not edited. No new authentication gate was added to the public segment; the nested booking layout keeps its existing guard.

## Deferred integration after PR 3 merges

Current `/flights` is still the branch's placeholder. No search components were added here. PR 3's selections are `useState` values in `flight-search-results.tsx`; navigating away/reloading currently loses them. A return URL preserves criteria only, not those objects.

1. In `frontend/src/components/flights/flight-result-card.tsx`, add a functional Details action alongside its existing action slot. Build the base with `routes.flight(option.flightId)` and append `URLSearchParams` for `cabin=option.cabinClass`, `passengers=query.adults + query.children + query.infants`, and `returnTo` containing the complete existing `/flights?...` criteria/page. Pass context from `flight-search-results.tsx` where the query and selections are available. Keep direct booking buttons and their existing helper unchanged.
2. For one-way cards this is sufficient. Do not pass `seatsRequired` as `passengers`, or claim DOB composition is preserved; it is not.
3. Before enabling **round-trip** Details links, add an agreed selection-persistence/rehydration contract in PR 3: persist both outbound/return flight IDs, selected cabin/options and query identity, restore them on return, and revalidate fresh data with PR 3's shared-cabin/reverse-route/UTC chronology rules. Account for choices on another result page. Do not enable links that merely abandon the current in-memory choices.
4. Mark round-trip context using `tripType=round-trip` and the relevant `returnId` / `outboundId`. This PR intentionally blocks booking there and sends the visitor back to search. To later enable direct details-to-round-trip booking, coordinate a separately tested handoff that validates both selected flights, keeps the outbound ID as the booking path, and passes shared `cabin`, total `passengers` and `returnId` together. Never repurpose a return-flight details ID as outbound or drop `returnId`.
5. Exact composition handoff still needs Omar's coordinated route/page/flow extension; adding ignored query fields does not solve it. Do not modify his code as part of the Details-link change without agreement.
6. Test one-way search -> details -> booking, return-to-search filters/page/preferences, both round-trip directions and cross-page choices, reload/Back/Forward, invalid/stale selections, same-cabin/chronology validation, and guest login return. Keep PR 3's direct booking regressions passing. Search-to-details end-to-end behavior is deferred, not claimed tested by this PR.

## Executed verification

From `frontend`:

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run build
node --test --experimental-test-isolation=none tests/flight-details.test.mjs tests/flight-details-booking.test.mjs tests/hotel-search.test.mjs
node --test --experimental-test-isolation=none tests/hotel-search-render.test.mjs
$env:FLIGHT_BROWSER_MODULE='file:///C:/Users/Yassin/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs'
$env:FLIGHT_BROWSER_CHANNEL='msedge'
node --test --experimental-test-isolation=none tests/flight-details-render.test.mjs
```

- Required typecheck/lint/build: passed. Build reports `ƒ /flights/[id]`; booking remains `ƒ /flights/[id]/book`. Initial sandbox build/browser/Vitest attempts hit `spawn EPERM`; reruns with process permissions passed. No source/config workaround or dependency installation.
- Unit + actual existing booking-page parser + existing hotel-query regressions: **18 passed** (7 detail rules, 3 booking contract, 8 hotel queries). The parser harness transpiles the actual untouched booking page with installed TypeScript, substitutes presentation dependencies, and never mounts payment or submits the flow.
- Flight production HTTP/browser: **17 passed**, including parent (15 HTTP subtests + 1 browser subtest). Covers profile/SEO, two-zone overnight dates, backend fares/inventory/policies, missing/valid/broken logos and optional fields, zero extra-bag limits, invalid timestamps/zones, valid navigation, sold-out/no-cabin/cancelled/departed/past states, repeated/malformed context, missing IDs/noindex, sanitized failure/recovery, guest booking return, preferences, expiry and responsive overflow. Without `FLIGHT_BROWSER_MODULE`, the optional browser subtest is explicitly skipped.
- Existing hotel SSR: **7 passed**, including parent (6 HTTP subtests).
- From `backend`: `npm.cmd test -- --run src/flight-bookings/trip-rules.spec.ts`: **9 passed**. Pure existing regression suite; no shared database startup.
- Browser: existing Playwright runtime and installed headless Edge, isolated localhost response stubs, guest API requests intercepted; no mutation methods. Screenshots at `frontend/.next/flight-details-checks/{375,768,1280}.png` are ignored verification artifacts, not deliverables. Reviewed mobile/tablet/desktop output. No exhaustive keyboard/assistive-technology or other-browser audit.
- Live attempts: public GETs for YS9101 (`6af6352590d9abe3123922b7`), YS9102 (`6af6352590d9abe3123922b9`) and CAI-DXB on 15 January 2027 all failed with **ECONNREFUSED** at `http://localhost:3000`. Historical Departed reports were not assumed current. No current live status, future fixture or authenticated live navigation is claimed.
- Final Git/whitespace checks are recorded in the implementation handoff. Only the listed feature files, this report and an appended AI prompt entry are intended changes; no staging/submission operation is authorized.

## Exact manual acceptance checklist

With your normal backend and frontend running on ports 3000/3001, inspect only; stop before Review booking/hold/payment. Live fixture content/status is currently unverified.

1. Open <http://localhost:3001/flights/6af6352590d9abe3123922b7> and <http://localhost:3001/flights/6af6352590d9abe3123922b9>. Compare with the corresponding <http://localhost:3000/api/flights/6af6352590d9abe3123922b7> and <http://localhost:3000/api/flights/6af6352590d9abe3123922b9> public responses. Check airline/code/number, airport names/locations, both local dates/zones, duration, status, fares/seats/allowances/policies. If Departed, expect disabled booking regardless of remaining seats.
2. Open <http://localhost:3001/flights/6af6352590d9abe3123922b7?cabin=Economy&passengers=4>. Preferences should show four total travellers; the departed state, if current, still blocks booking. No party total is displayed.
3. Open <http://localhost:3001/flights/6af6352590d9abe3123922b7?cabin=Economy&passengers=0>, then <http://localhost:3001/flights/6af6352590d9abe3123922b7?cabin=Economy&passengers=1&passengers=2>. Expect inline errors and no booking link. Correct the input and check recovery where the flight is otherwise eligible.
4. Open <http://localhost:3001/flights/6af6352590d9abe3123922b7?cabin=Economy&passengers=3&returnId=6af6352590d9abe3123922b9&returnTo=%2Fflights%3FdepartureAirport%3DCAI%26arrivalAirport%3DDXB%26departureDate%3D2027-01-15%26tripType%3Dround-trip%26returnDate%3D2027-01-17%26adults%3D2%26infants%3D1>. Expect the round-trip warning, no booking link, and a Return to search URL preserving all supplied criteria. The destination is a placeholder until PR 3 merges; it does not yet restore selections.
5. Open <http://localhost:3001/flights/bad-id> and <http://localhost:3001/flights/000000000000000000000000>. Expect flight-not-found/noindex if the second ID is absent (backend must be reachable to distinguish missing from failure). Malformed IDs never call the API.
6. With the backend stopped, open <http://localhost:3001/flights/6af6352590d9abe3123922b7?cabin=Economy&passengers=4>. Expect a safe error and Try again preserving both preferences; restore the backend and retry. Do not read environment or private login files for this check.
7. Guest-only route check: <http://localhost:3001/flights/6af6352590d9abe3123922b7/book?cabin=Economy&passengers=4> should redirect through the existing refresh/login flow with the full return URL. This checks the protected route only, not eligibility of that historical flight. Do not submit it.
8. Resize details to 375/768/1280 pixels; inspect stacked/paired airport and cabin panels, wrapping, labels, focus indication, fallback logo, feedback and absence of horizontal overflow. Follow an existing itinerary suggestion's flight link and confirm this public destination resolves without editing the itinerary.
9. For deterministic future-flight, sold-out, cancellation, overnight, missing-policy, broken-logo, expiry and positive booking-link checks, run the isolated browser suite above. It supplies synthetic ID `111111111111111111111111` on ephemeral loopback ports and closes them after testing; that ID is **not** a shared live fixture. A positive live manual URL cannot be supplied until an existing future live flight is discovered. Do not create or modify fixtures to obtain one.

Remaining limits: flight favourites unsupported by the real contract; PR 3 search links/selection persistence deferred; no exact age-group composition handoff; current live fixture/API and authenticated end-to-end flow unverified; no bookings, holds, payments or refunds submitted.

## User-reported manual acceptance and badge follow-up - 5 December 2026

These results were reported by the user after the original implementation. They supplement the earlier agent-run results above; they are not independently executed live checks by the agent.

| Manual check | User-reported result |
| --- | --- |
| Direct flight details YS9101 | Passed |
| Direct return flight YS9102 | Passed |
| Airport-local times | Passed |
| Cabin information and pricing | Passed |
| Cancellation policies | Passed |
| Unavailable flight protection | Passed |
| Malformed flight ID | Passed |
| Nonexistent flight ID | Passed |
| Invalid passenger count | Passed |
| Repeated passenger parameter | Passed |
| Round-trip protection | Passed |
| Live available flight booking navigation | Passed |
| Guest login-return navigation | Passed |
| Responsive design | Passed |

**Total: 14/14 user-reported manual checks passed.**

The historical flight displayed "No cancellation tiers provided". Populated live cancellation tiers and the underlying policy response were not independently verified. Exact future flight fixture IDs were not recorded.

The user also observed that departed YS9101 showed a green Economy "Available" badge with 10 remaining seats, although selection and booking were disabled. Corrected only the badge presentation in `flight-cabins.tsx`, reusing its existing `flightBookingIssue` and `cabinBookingIssue` results:

- Eligible flight and eligible cabin with seats: **Available** (success tone).
- Eligible flight and zero remaining seats: **Sold out** (warning tone).
- Ineligible flight, including Cancelled, Departed or an elapsed Scheduled departure: **Unavailable** (warning tone), regardless of the remaining count.
- Unknown/invalid cabin availability or another cabin eligibility issue: **Unavailable** (warning tone).

The supplied remaining-seat count stays visible. The existing expiry timer updates flight eligibility and therefore the badge while the page stays open. Passenger-validation errors, missing cabin selection and round-trip/form-context restrictions do not independently relabel cabin availability. Booking eligibility, API contracts, pricing, passenger validation and shared database records were not changed. No deferred integration was implemented.

Follow-up verification from `frontend`:

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run build
node --test --experimental-test-isolation=none tests/flight-details.test.mjs tests/flight-details-booking.test.mjs
$env:FLIGHT_BROWSER_MODULE='file:///C:/Users/Yassin/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs'
$env:FLIGHT_BROWSER_CHANNEL='msedge'
node --test --experimental-test-isolation=none tests/flight-details-render.test.mjs
```

All three required checks passed. Rule/booking-parser regressions: **10 passed**. Production SSR/headless Edge suite: **19 passed**, including the parent (17 HTTP subtests and one browser subtest). Badge regressions cover Available/Sold out, cancelled/departed/elapsed departures with actual inventory preserved, missing/null/negative/fractional availability, invalid cabin fare, separation from form errors and round-trip restrictions, and an open page transitioning to Unavailable at departure. Tests use isolated response stubs; no live API, booking or database mutation was performed for this follow-up. The user-reported manual checks preceded this correction; the corrected badge was verified by the automated tests, not a new independently executed live manual run.
