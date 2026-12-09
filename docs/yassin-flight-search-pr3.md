# Yassin: flight search PR 3

## Scope and preflight (5 December 2026)

Implemented public flight search and the handoff supported by the existing booking flow. Flight details (PR 4), home search and airline moderation remain outside this PR. No booking, payment, cancellation or backend implementation was changed.

Before edits:

- Branch: `feature/FLT-11-flight-search-ui`.
- HEAD, local `develop`, cached `origin/develop` and `git ls-remote origin refs/heads/develop`: `f7d70f6e35c7d3db179c34894a70e55ed4a5b1f7`.
- Working tree: clean. Remote verification required a network-enabled retry after the sandbox proxy failed.
- Reviewed `AI_RULES.md`, `frontend/AGENTS.md`, `frontend/README.md`, installed Next.js 16.4.6 page/Form/loading/server-client documentation, the PR 1 hotel search notes and implementation, the targeted flight/airport/search/booking files, and Omar's merged `51dbaf1` changes.
- Read Yassin's assignment in both work splits and the project description's rendering and AI-log sections. These are project reference documents; the pasted PR 3 request determines this implementation's narrower scope.

## Requirement assessment

The source of business rules is `docs/requirements/Final_ SP1_Reviewed_Requirements.xlsx`, **Mandatory** sheet. Relevant inspected cells are D18 (FLT-02), D25 (FLT-11), D26 (FLT-12), D27 (FLT-15), D86/D88-D90 (GEN-02/04/05/06), D96 (FLT-30), D98 (PAY-04), D99-D100 (GEN-12/13) and D102-D105 (GEN-14..17).

| Requirement | Implementation and limits |
| --- | --- |
| FLT-02, GEN-12 | Official IATA/name/city/country/zone snapshot reused from the existing itinerary reference file. No second dataset or seed writes. Backend airport validation remains authoritative. Live `/api/airports` contained the same eight airports. |
| FLT-11 | Public dynamic SSR search, airport/date/passenger validation, backend availability, flight/cabin selection and booking links. Positive results tested with isolated HTTP responses; tested live future searches were empty. |
| FLT-12(a) | Outbound and return choices, UTC chronology checks, shared cabin class, one handoff URL with both flight IDs. Existing unified booking is reused. No payment/cancellation execution was performed. |
| FLT-12(b) | Adult/child/infant inputs, adult minimum, infant/adult restriction, backend seat requirements and party quotes. Booking receives total travellers including infants and classifies DOBs. Exact searched age-group composition cannot be enforced through the existing route; see coordination below. |
| FLT-12(c) | Optional Economy, Premium Economy, Business or First filter. |
| FLT-15 | Inclusive minimum/maximum cabin fare filters, range validation, price/duration/departure sorting and ascending/descending direction. Filters are per seated passenger per leg, not party totals. |
| FLT-30 | Shows only options supplied by public search, which filters Scheduled future flights of active EGP airlines with sufficient cabin seats. Booking rechecks status and availability. No frontend status transition logic. |
| GEN-06 | UTC timestamps formatted through existing `localTime` / `formatDateTime` with each airport's IANA zone. Departure date checked against today at the departure airport. Offset-free response display strings are never parsed as instants. |
| PAY-04 | EGP enforced by current backend currency constant and frontend query validation; backend amounts formatted unchanged. The workbook specifies one platform currency; EGP is the repository's configured currency. |
| GEN-02/04/05/13 | Inline validation, initial/empty/error/retry/loading states, duplicate parameter rejection, safe pagination and ten options per leg. Backend enforcement unchanged. |
| GEN-14..17 | Shared UI/tokens, responsive layouts, explicit fare labels, selection feedback and preserved URL criteria. Headless Edge interaction and screenshots checked at 375/768/1280 pixels; no horizontal overflow. Not an exhaustive accessibility or cross-browser audit. |

FLT-12 is supported within the current shared-cabin/DOB booking contract. This PR does **not** certify complete preservation of searched passenger composition or independently verify one payment/reference/cancellation end to end.

## Current public API

`GET /api/flights/search` (public, no login needed).

| Parameter | Current backend contract |
| --- | --- |
| `departureAirport`, `arrivalAirport` | Required distinct official uppercase IATA codes. |
| `departureDate` | Required real `YYYY-MM-DD`, local date at outbound origin; cannot precede origin-local today. Search excludes already-departed instants even on today's date. |
| `tripType` | `one-way` (default) or `round-trip`. |
| `returnDate` | Required for round trip, local calendar date at return origin; cannot be earlier than departure date. One-way forbids it. |
| `adults`, `children`, `infants` | Integers, defaults 1/0/0; adult minimum 1, others minimum 0, infants <= adults. Seats required = adults + children. Search checks safely representable counts. |
| `cabinClass` | Optional `Economy`, `Premium Economy`, `Business`, `First`. |
| `minPrice`, `maxPrice` | Optional finite nonnegative inclusive cabin fare limits, min <= max. |
| `currency` | Optional, only `EGP`; results always EGP. |
| `sortBy`, `sortOrder` | `price` / `duration` / `departureTime` (default price); `asc` / `desc` (default asc). |
| `page` | Positive integer, default 1, safe offset, size fixed at 10. The same page applies to both legs. |

Response: `{ tripType, passengers: { adults, children, infants, seatsRequired }, outbound: { items, meta, message? }, return?: { items, meta, message? } }`.

Each item is one flight/cabin option: `flightId`, `cabinId`, `flightNumber`, `airline`, `origin`, `destination`, UTC `departureTime`/`arrivalTime`, local display strings, `durationMinutes`, `cabinClass`, `seatsRemaining`, `price`, `totalPrice`, `currency`, `freeBaggage`, `maxBagWeightKg`.

`price` is the adult/child cabin fare; `totalPrice` is the backend party quote for **one leg**, including infants. Adults and children pay full fare and occupy seats; infants pay 10% and take no seat. The UI does not calculate fares, infant charges or a combined-trip payable total. Booking supplies the final whole-trip summary and optional baggage fees.

`meta` is `{ page, pageSize: 10, totalItems, totalPages }`. Results are cabin options, so a flight with two cabins may occupy two rows. Ties use flight ID then cabin ID. An out-of-range page returns an empty slice without clamping.

The existing search service calls `markDeparted()` internally. Verification issued public GET requests only; this PR introduced no database writes or fixture changes.

## Frontend URL and rendering contract

`/flights` uses the same named query parameters as the API. Missing optional values receive backend-compatible defaults. Blank cabin and price controls are omitted from API requests. Unknown URL parameters are ignored and never forwarded. Repeated recognized parameters are rejected rather than silently selecting one value. Invalid input renders feedback without calling search.

The frontend caps the total at nine travellers, including infants, because both the current booking route and `BookingRequestDto` accept at most nine. This is a booking integration constraint; the search endpoint itself has no nine-person maximum.

Submitting the reusable Next `Form` resets `page`. A one-way form disables the return input so it is not submitted. A direct one-way URL containing a return date is rejected. Criteria and pagination use links and support browser navigation. Search API calls use `serverFetch` with `auth: false` and `cache: "no-store"`. Async `searchParams` makes `/flights` dynamic; production build confirms `ƒ /flights`. SEO title/description are supplied. The form uses client state for trip-type switching and submit feedback; the results use client state for flight selection and are rendered into initial server HTML.

Pagination uses the shared `Pagination` component and the leg with the larger page count. Both legs advance together, including when one leg has fewer pages; no unsupported `outboundPage`/`returnPage` API parameters are invented. A first-page recovery link handles an out-of-range request.

## Selection and actual booking handoff

One way: `routes.bookFlight(flightId, { cabin, passengers })`.

Round trip: `routes.bookFlight(outboundFlightId, { cabin, passengers, returnId: returnFlightId })`.

Here `passengers = adults + children + infants`, **not** the seats required. Existing booking types and `routes.ts` remain unchanged. The booking page reads only `cabin`, `passengers` and `returnId`; it initializes that many passenger forms. The flow posts:

```text
{
  flightId,
  returnFlightId?: returnId,
  cabinClass: cabin,
  passengers: [{ fullName, dateOfBirth, passportNumber, extraBags }]
}
```

The current backend accepts one `cabinClass` for both flights, rather than cabin inventory IDs or separate cabin choices. Passenger types come from dates of birth on the **outbound airport-local departure date**. Adults/children consume seats; infants do not. Omar's existing summary/hold flow handles both segments together, with one booking/payment/reference and whole-trip cancellation. Search never creates bookings, holds or payments.

Round-trip booking remains disabled until both choices are compatible. The reverse route must match, flight IDs must differ, cabins must match and return departure must be strictly after outbound arrival using UTC instants. Selecting an incompatible new outbound clears the old return and explains why. Summary shows both selections and separate backend leg quotes. Selections survive pagination within the mounted search and reset when criteria change. Reloading/leaving the page resets selections; they are not persisted to storage or the URL. Availability can change after selection and is revalidated by booking.

Protected booking routes preserve login/refresh-return behavior and the complete query. Guest redirect to `/session/refresh?returnTo=...` was tested. No authenticated live session or booking submission was tested.

### Coordination with Omar

The existing booking URL cannot carry/enforce `adults`, `children`, `infants` independently: only their sum survives the handoff. Search explains that DOBs must match the requested composition and booking confirms actual types/prices. This is a precise remaining integration gap, not full preservation of age-group counts.

Smallest proposed follow-up: optional `adults`/`children`/`infants` route fields, parsed by the booking page and passed to the passenger flow as an expected composition. Compare that expectation with the backend-returned classified summary before proceeding, with clear mismatch feedback. Keep legacy `passengers` links working. Backend DOB classification must remain authoritative. This needs Omar's coordinated change/authorization; adding ignored parameters to the route helper alone would not solve it.

Different cabin classes per leg require a separate booking DTO/service enhancement. This PR instead restricts the selection to the single shared class already supported. No such enhancement is required for the workbook's same-cabin round-trip outcome.

### Deferred PR 4

Result cards intentionally have no flight-details link. `/flights/[id]` is deferred. `routes.flight(id)` and Nour's existing itinerary links remain unchanged; their destination is still pending PR 4. Once details exists, add the details action without changing booking URLs or the search contract.

## Verification

Required frontend checks passed:

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run build
```

The first sandbox build compiled but failed spawning TypeScript workers (`EPERM`); a process-enabled rerun passed. No dependencies, fonts, environment files or shared configuration were changed.

Focused tests (run from `frontend`):

```powershell
node --test --experimental-test-isolation=none tests/flight-search.test.mjs tests/flight-booking-contract.test.mjs tests/hotel-search.test.mjs
node --test --experimental-test-isolation=none tests/flight-search-render.test.mjs
node --test --experimental-test-isolation=none tests/hotel-search-render.test.mjs
```

- Flight query/selection/route tests: 19 passed.
- Actual existing booking page/passenger-flow rendering regressions: 3 passed (one-way, round-trip, infant forms, selected cabin, legacy/invalid routes). No requests are submitted.
- Existing hotel query tests: 8 passed.
- Flight production SSR: 9 HTTP subtests plus 1 optional browser subtest, all passed when the browser was enabled (11 including the parent). The standalone command skips the browser unless configured.
- Existing hotel production SSR: 6 subtests passed (7 including the parent).
- From `backend`: `npm.cmd test -- --run src/flight-bookings/trip-rules.spec.ts`: 9 passed. Initial sandbox Vitest worker startup was blocked; process-enabled rerun passed. This suite is pure and does not start the shared application or database.

The loader transpiles local TS/TSX using the already-installed TypeScript package. SSR tests use isolated in-memory HTTP stubs and a production Next server on ephemeral loopback ports, following the hotel test approach. Synthetic `totalPrice` deliberately differs from any frontend arithmetic to prove the UI renders backend values. Offset-free local strings deliberately disagree with UTC fields to verify correct time formatting.

Optional headless browser command used on this workstation (existing runtime Playwright and installed Edge; no dependency installation):

```powershell
$env:FLIGHT_BROWSER_MODULE = 'file:///C:/Users/Yassin/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs'
$env:FLIGHT_BROWSER_CHANNEL = 'msedge'
node --test --experimental-test-isolation=none tests/flight-search-render.test.mjs
```

Browser checks cover hydration, return selection ordering, mixed cabins, equal/before-arrival chronology, correct final link, cross-page selection retention, incompatible outbound reset, clearing choices, switching to one-way without return date, and page reset. Screenshots of forms/cards were visually inspected at mobile and desktop widths; tablet overflow was checked too. This is an isolated headless browser test, not authenticated live booking verification.

Live read-only checks on 5 December:

- `/api/airports`: 200, eight official airports matching the snapshot.
- Historical `YS9101` (`6af6352590d9abe3123922b7`): Departed, 26 November 08:00-11:00 UTC, Economy cabin `6af6352590d9abe3123922b8`, EGP 1000, ten remaining seats, active airline.
- Historical `YS9102` (`6af6352590d9abe3123922b9`): Departed, 29 November 06:00-10:00 UTC, Economy cabin `6af6352590d9abe3123922ba`, EGP 1000, ten remaining seats, active airline.
- CAI-DXB 15 January 2027, return 17 January: one-way and round-trip searches returned 200 with zero options, correct passenger composition and size-ten metadata.
- Identical airports, inverted prices and infants > adults: backend returned 400 validation errors.
- Frontend HTTP/SSR on port 3001: initial, empty one-way, empty round trip and invalid identical-airport states returned 200 with expected feedback.

Neither historical fixture is eligible for a positive current handoff. No fixtures, accounts, bookings, holds, payments or refunds were created/updated/deleted by test code. Positive search/selection is verified with isolated responses; current populated live search and authenticated end-to-end booking remain unverified.

## Manual acceptance checklist

Run frontend on `http://localhost:3001` and backend on `http://localhost:3000`. Dates below were future at verification; use future dates if repeating later. Current data may differ. Do not submit a booking, hold or payment during these checks.

1. Open <http://localhost:3001/flights>. Check initial guidance, keyboard labels, official airport names/codes/locations, and clear search.
2. Open <http://localhost:3001/flights?departureAirport=CAI&arrivalAirport=DXB&departureDate=2027-01-15&tripType=one-way&adults=2&children=1&infants=1>. Expect empty results with the currently checked data; do not repurpose departed fixtures.
3. Open <http://localhost:3001/flights?departureAirport=CAI&arrivalAirport=DXB&departureDate=2027-01-15&tripType=round-trip&returnDate=2027-01-17&adults=2&children=1&infants=1>. Expect two labelled legs and disabled continuation without both choices.
4. Open <http://localhost:3001/flights?departureAirport=CAI&arrivalAirport=CAI&departureDate=2027-01-15>. Check the inline airport error. Change the second `CAI` to `ZZZ`, remove `departureDate`, or set `2099-02-29`; verify field feedback.
5. Open <http://localhost:3001/flights?departureAirport=CAI&arrivalAirport=DXB&departureDate=2027-01-15&tripType=round-trip>. Verify missing return feedback; use `returnDate=2027-01-14` to test ordering. Switch to one-way in the form and submit: the URL must omit returnDate.
6. Open <http://localhost:3001/flights?departureAirport=CAI&arrivalAirport=DXB&departureDate=2027-01-15&adults=1&infants=2>. Check infant feedback. Repeat with `adults=0`, `children=1.5`, `cabinClass=Invalid`, or `adults=1&adults=2`.
7. Open <http://localhost:3001/flights?departureAirport=CAI&arrivalAirport=DXB&departureDate=2027-01-15&minPrice=2000&maxPrice=1000>. Check range feedback. Change to `minPrice=0&maxPrice=1500.125&sortBy=duration&sortOrder=desc&page=2`; submitting must preserve filters and reset page. Try `page=0` for validation and `page=999` for recovery.
8. For deterministic populated results, run the isolated browser suite above. When suitable **existing future live flights** are available, use their dates in steps 2-3 and compare displayed UTC-to-zone times, remaining seats, fare/party labels and baggage to the public API. Do not create fixtures to force a match.
9. With populated round-trip results: select outbound; incompatible return cabins and return departures at/before arrival must be disabled with a reason. Select a valid return; inspect the continuation URL for outbound ID, shared cabin, total travellers (including infants) and `returnId`. Page forward/back and check retention; change criteria and check reset.
10. As a guest, follow a generated continuation link and verify session refresh/login preserves the complete returnTo URL. If manually signing in with your own account, inspect the existing passenger form count and shared cabin only; stop before Review booking. Compare DOB-derived types in a separately authorized booking test if the composition handoff is later enhanced.
11. Test Back/Forward, retry after an unavailable backend, loading feedback, keyboard operation and widths 375/768/1280. Verify no new flight-details links appear. Existing itinerary flight-detail links remain deferred to PR 4.

No staging, commit, push, PR creation or merge is authorized by this implementation request.


## Manual acceptance results - 5 December 2026

User-reported live browser testing:

- Initial flight search page: Passed.
- One-way search: Passed.
- Round-trip search: Passed.
- Identical airports: Passed.
- Invalid departure date: Passed.
- Invalid return date: Passed.
- Invalid passenger counts: Passed.
- Invalid price filters: Passed.
- Filters and sorting: Passed.
- Responsive design: Passed.
- Live one-way booking navigation: Passed.
- Live round-trip booking navigation: Passed.

Overall: 12/12 manual acceptance checks passed.

Live navigation was reported successful by the user.
Exact live fixture IDs were not recorded in this report.

Passenger age-group composition handoff remains a
known integration limitation. Full payment and
cancellation verification remains outside this scope.
