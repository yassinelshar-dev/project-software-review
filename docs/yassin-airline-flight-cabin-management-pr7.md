# PR 7: airline moderator flight and cabin management

Implemented for Yassin Shawr, 5 December 2026. Primary route:
`/moderator/airline/flights`.

## Scope and initial audit

The initial working tree was clean on `feature/airline-profile-policies-ui`.
Fetched origin, reviewed its profile/policy changed-file list, and created
`feature/airline-flight-cabin-management-ui` directly from `origin/develop`.
HEAD equals that fetched base; PRs #58, #63, #64, #65 and #66 are ancestors.
No merge, rebase, commit, push or staging was performed.

Read root instructions, `AI_RULES.md`, frontend instructions/README, installed
Next.js server/client and fetching guides, the Mandatory workbook, Milestone 1
split pages 3-4, supplied Milestone 2 split v3, repository/supplied project
descriptions, Yassin's backend implementation/follow-up evaluation and PR 5 notes.
Inspected actual controllers, DTOs, schemas, services, assignment/auth guards,
booking-history binding, cancellation consumer, reference helpers and shared UI.
The supplied split's older PR-status snapshot is reference material; this task's
pasted request controls scope and delivery. No missing essential backend CRUD
operation was found. Home/search, profile/policy editing, booking/payment and
shared authentication implementations are outside this PR.

## Requirement coverage

Authoritative source: `docs/requirements/Final_ SP1_Reviewed_Requirements.xlsx`,
Mandatory sheet. EGP is the existing platform constant; PAY-04 itself requires
one platform currency without naming it.

| Requirement / row | Implementation |
| --- | --- |
| FLT-03 / 19 | Flight number, official distinct airports, airport-local date/times; future departure and UTC arrival ordering; backend duplicate-number/date errors. |
| FLT-04 / 20 | Exact four categories, unique per flight; positive whole capacity, positive finite fare/weight and nonnegative whole free bags. |
| FLT-05 / 21 | Changed-only supported schedule/cabin properties, capacity at least booked + held, explicit historical-booking rejection; existing booking prices and notifications stay backend-owned. |
| FLT-06 / 22 | Explicit cancel confirmation; explains cancelled bookings, full refunds, hold release and passenger notifications; exact existing request and honest processing feedback. |
| FLT-30 / 96 | Display effective backend Scheduled/Departed/Cancelled; only Scheduled exposes edits/cancellation. No independent lifecycle calculation/worker. |
| GEN-05 / 89 | Server-rendered first page; backend page size 10, status-preserving links, filter resets page, empty/out-of-range recovery. |
| GEN-06 / 90 | UTC response instants formatted in each airport's IANA zone; local form values sent unchanged with optional matching offsets. |
| PAY-04 / 98 | EGP cabin inputs; stored backend fares displayed with shared formatter, no conversions or booking-price calculations. |
| ACC-15 / 14 | Server role checks and assigned-provider reads; deactivated provider visibility/creation restrictions follow actual backend contracts. |

## Actual backend contracts

All paths below use the shared helpers, which apply `/api` and existing cookie
authentication. Unknown/invalid fields and ownership/state races remain subject
to backend validation.

| Operation | Contract used |
| --- | --- |
| Assigned airline | `GET /airlines/mine` -> `_id`, `name`, `currency`, `status`; policy/profile extras are unused. Identity is never read from URL/form input. |
| Management list | `GET /flights/mine?page=N&status=Scheduled\|Departed\|Cancelled`; omit empty status. `{items, meta:{page,pageSize,totalItems,totalPages}}`. Only these supported query keys are forwarded. |
| Create flight | `POST /flights`: `{airlineId, flightNumber, departureAirport, arrivalAirport, departureLocal, arrivalLocal}`. Returns FlightResponseDto, not an enriched management item. |
| Edit schedule | `PATCH /flights/:id`: changed `departureAirport`, `arrivalAirport`, `departureLocal`, `arrivalLocal` only. Airport changes include the corresponding local time. Airline/number cannot be patched. |
| Add cabin | `POST /flights/:id/cabins`: `{cabinClass,seatCount,price,freeBaggage,maxBagWeightKg}`. |
| Edit cabin | `PATCH /flights/:id/cabins/:cabinId`: changed capacity/price/baggage fields only; no cabin-class change or inventory counters. |
| Cancel | `POST /flights/:id/cancel` with exactly `{confirmed:true}`. Repetition is idempotent on the backend. |
| Bookings | Link to existing `routes.airlineFlightBookings(id)`. No booking UI/API duplication. |

Cabin strings are exactly `Economy`, `Premium Economy`, `Business`, `First`;
the existing frontend constant mirrors the backend enum. Cabin responses expose
`bookedSeats`, `heldSeats`, `seatCount`, optional `seatsRemaining` and fare/baggage
fields. Remaining seats use the backend value, falling back to the same inventory
arithmetic for raw mutation responses that omit it. No inventory counters are
submitted. Backend atomic predicates remain authoritative under concurrent holds.

`FlightsService.create` calls `assertActive`; schedule/cancel use `managed` and
Scheduled checks; cabin mutations additionally call `assertCurrency`. Thus a
deactivated airline cannot create flights, remains readable, and may still manage
existing Scheduled flights. ACC-15 preserves existing confirmed bookings. The UI
does not invent a blanket provider-edit ban. Legacy non-EGP creation/cabin pricing
is disabled without relabelling stored fares; schedule/cancel retain supported
behavior. Suspended/deactivated **accounts** remain blocked by existing auth.

## Architecture and security

- The existing airline layout keeps its exact `requireRole` protection and gains
  only navigation. The flight page also checks the role before its private reads,
  because layouts/pages can execute concurrently. Auth redirects are rethrown,
  never caught as ordinary loading errors.
- Dynamic server rendering obtains the assigned airline and own paginated flights
  through `serverFetch`. Interactive islands use only `apiFetch`. No new fetch
  wrapper, token storage, dependency, server endpoint or schema was introduced.
- Flight cards show schedule, effective status, cabins and booked/held/remaining
  seats. Details expand within the owned card. This avoids the public detail
  endpoint's existing global `markDeparted()` side effect just to open management
  details. Missing airport references explicitly fall back to UTC.
- Foreign records are also excluded from rendering, although server ownership and
  role checks remain the actual security boundary. Every mutation still reaches
  the existing backend guards and assigned-provider verification.
- `Container`, cards, fields, pagination, feedback and confirmation all reuse the
  shared design system. Forms have names/labels, inline backend errors, busy states
  and synchronous request locks. Cancellation errors appear inside the open modal.

## Validation and time handling

Flight numbers are trimmed; the backend normalizes case and enforces its unique
airline/number/origin-local-departure-date index. No invented flight-number regex
or length restriction was added. Airports come from `searchAirports`, the existing
official snapshot, without copying or editing reference data.

Date/time fields accept local calendar values and optional separate `+HH:mm` or
`-HH:mm` offsets. Local-time validation follows the existing backend algorithm:
explicit IANA-zone formatting, real calendar validation, UTC candidate matching,
DST-gap rejection, and requiring a matching explicit offset for a repeated time.
Only an explicit `Z`/offset timestamp is ever parsed as an instant. Browser/host
timezone is never used for airport-local interpretation. Existing schedule drafts
derive both local time and matching offset from the UTC instant, preserving the
chosen occurrence of a DST fold. Changing an airport clears its previous offset.
If a date edit crosses DST, clear or update the optional offset to match that date.
The backend performs the authoritative conversion and UTC storage.

Client validation checks required fields, different airports, departure strictly
in the future, arrival strictly after departure in UTC, finite positive prices and
bag weights, safe whole capacity >0, safe whole free bags >=0, cabin uniqueness,
and capacity >= snapshot booked + held. Changed-only PATCH bodies omit immutable
properties, unchanged values and all booking/inventory counters. Errors from
historical bookings are shown regardless of current occupied seats; no historical
booking inference is made. The existing all-state booking-history adapter is
integrated in FlightBookingsModule. Schedule updates use the backend outbox and
notification consumer; no frontend notifications are sent.

## Failure and retry behavior

Creation is deliberately two explicit operations, not a simulated transaction:
save the flight, then add cabins against its returned identity. The saved flight
remains visible in the cabin-setup panel. A rejected cabin keeps its draft and
retries only that cabin; the flight-creation form is gone. Successful cabin classes
are unavailable for another add operation. Concurrent duplicates still rely on
the existing unique index.

Successful mutation responses update local display immediately, then refresh the
assigned airline/list. If refresh fails, successful data stays visible and further
mutations are disabled. Retry performs GETs only. Refresh errors never cause an
already successful POST/PATCH to be resent. Form locks/ref guards prevent rapid
flight/cabin/cancellation duplicates.

A network/5xx result can be ambiguous because creation has no idempotency-key
contract. The form explicitly warns and locks submission. Close it, refresh and
inspect saved records before reopening/retrying; no blind automated retry occurs.
The created-flight identity is retained in memory during the current setup, not
across a full reload or navigation. After reloading, locate that saved flight in
the list and manage its cabins there. A flight outside the current filter/page
may require All statuses/another page to inspect authoritative cabin state.

Cancellation uses the existing transactional flight/outbox operation and booking
consumer. It never runs on mount, read, dismissal or Escape. The response does
not expose downstream per-booking/refund/notification completion. Feedback says
the flight was cancelled and processing belongs to the booking service, without
claiming all refunds/notifications completed. On failure, inspect/refresh status
before retrying. No parallel refund or notification workflow was added.

## Automated verification actually executed

All mutation UI tests use in-memory HTTP mocks, not MongoDB. A random loopback
backend receives SSR traffic; browser `/api` traffic is intercepted **before**
Next's build-time rewrite. Browser requests to other origins are aborted. No
shared backend was started, no seed/fixture script ran, and no live flight,
booking, cabin, account, policy, payment, refund or notification was mutated.

Commands run in `frontend/`:

| Exact command | Result |
| --- | --- |
| `npm run typecheck` | Pass. |
| `npm run lint` | Pass. |
| `npm run build` | Pass; new route is dynamic SSR. |
| `node --import ./tests/flight-test-loader.mjs --test --test-isolation=none tests/flight-management.test.mjs` | 39/39 pass. |
| `node --test --test-isolation=none tests/flight-management-ui.test.mjs` | 24/24 pass: 23 substantive subtests plus enclosing suite. |
| `node --import ./tests/flight-test-loader.mjs --test --test-isolation=none tests/flight-search.test.mjs tests/flight-details.test.mjs tests/hotel-search.test.mjs tests/hotel-details-query.test.mjs` | 38/38 pass. |
| `node --import ./tests/flight-test-loader.mjs --test --test-isolation=none tests/flight-details-booking.test.mjs` | 3/3 pass. |
| `node --test --test-isolation=none tests/flight-booking-contract.test.mjs` | 3/3 pass. |
| `node --test --test-isolation=none tests/flight-search-render.test.mjs` | 11/11 pass, including browser interaction. |
| `node --test --test-isolation=none tests/flight-details-render.test.mjs` | 19/19 pass, including browser interaction. |

New browser tests require an existing Playwright installation via
`PLAYWRIGHT_MODULE`; optional `PLAYWRIGHT_CHANNEL` defaults to installed `msedge`.
For this run, `PLAYWRIGHT_MODULE` was
`C:\Users\Yassin\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\node_modules\playwright`.
Existing flight render suites used `FLIGHT_BROWSER_MODULE` set to
`file:///C:/Users/Yassin/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs`
and `FLIGHT_BROWSER_CHANNEL=msedge`. No dependency was installed.

Commands run in `backend/`:

| Exact command | Result |
| --- | --- |
| `npm run build` | Pass. |
| `npm run lint` | Pass, type-aware oxlint. |
| `npm test` | 31 files, 201/201 pass; error-path log messages use mocked services. |
| `node --test --test-isolation=none test/airline-moderator-read.e2e.mjs` | 17/17 pass with real Nest routing/guards and model/session mocks; no database/application worker. |

Final successful runs total 355 counted tests, including enclosing Node test
parents; 0 failures/skips. New coverage includes SSR, ten-item pages, status and
invalid query handling, empty/error/loading/retry states, wrong role/guest/session/
forced-password restrictions, missing assignment/provider, deactivated provider,
ownership/ID/state rejection, payloads, local time/UTC/DST, cabin capacity/uniqueness,
partial failure/retry, retained creation identity, failed refresh, schedule/history
errors, price updates, cancellation/dismissal, and rapid duplicate submissions.
Responsive list/create/cabin/modal checks pass at 375/768/1280 with no horizontal
overflow; screenshots were visually inspected. Screenshots remain in ignored
`frontend/.next/pr7-screenshots/`, not deliverable source.

Initial sandbox build stopped at worker `spawn EPERM`; an allowed rerun passed.
Initial browser assertions needed required-label/SSR-comment normalization and
an auth redirect wait instead of network-idle waiting; corrected tests passed.
An initial existing-search browser run selected missing default Chromium; rerun
with installed Edge passed. A combined same-process regression run caused two
existing booking test files' module hooks to share cached imports; separate
process runs passed. No teammate implementation was changed for these harness
issues. Expected restricted-account SSR errors are logged during negative tests;
no runtime browser errors occurred in the new suite.

## Changed files

- `frontend/src/app/moderator/airline/layout.tsx`: add profile/flights navigation;
  keep the same role guard.
- `frontend/src/app/moderator/airline/flights/page.tsx`: authorized dynamic SSR,
  query validation and initial state.
- `frontend/src/app/moderator/airline/flights/loading.tsx`: route loading UI.
- `frontend/src/app/moderator/airline/flights/error.tsx`: route error/retry UI.
- `frontend/src/app/moderator/airline/flights/flight-management.tsx`: list,
  details, two-step setup, cabins, cancellation and refresh handling.
- `frontend/src/app/moderator/airline/flights/flight-forms.tsx`: validated forms,
  backend error display and request guards.
- `frontend/src/lib/flights/management.ts`: types, feature URLs and pure validation.
- `frontend/tests/flight-management.test.mjs`: pure validation/contract tests.
- `frontend/tests/flight-management-ui.test.mjs`: isolated SSR/browser tests.
- `docs/yassin-airline-flight-cabin-management-pr7.md`: this report.
- `AI_PROMPTS.txt`: append-only material prompt record.

## Manual acceptance checklist (not claimed performed live)

Use an explicitly isolated backend/database for mutations and mocked/test payment
and notification services. Do not execute this checklist's writes on the team's
shared database merely to verify this PR.

1. Sign in as an existing test airline moderator, complete any required password
   change, and open `/moderator/airline/flights` via airline navigation.
2. Check the assigned airline, ten-flight pages, every status filter, origin and
   destination local times, cabin fares/counters, details and existing bookings link.
3. Create a uniquely numbered flight using two different official airports and
   future local times. Verify invalid UTC ordering/past times and duplicate number
   errors; check UTC storage in the isolated backend if required.
4. Add each supported cabin exactly once; test invalid numbers, zero free bags,
   fractional valid fare/weight, capacity equal to booked+held and below that sum.
5. Save schedule and cabin changes; confirm unchanged/immutable fields are omitted,
   booking prices are unchanged and backend time notifications occur once as owned
   by the existing workflow. Try an airport edit with cancelled/expired booking
   history and zero current seats: backend rejection must remain clear.
6. Inject a cabin failure after flight creation; retry the cabin and verify only
   one flight exists. Inject a GET failure after successful save; retry refresh and
   verify no write is repeated. For an ambiguous write, inspect saved state first.
7. Open cancellation, dismiss/Escape and verify no mutation. Confirm once and check
   Cancelled display/list refresh. Inspect downstream booking/refund/hold/notification
   processing in the isolated backend; the frontend does not report completion.
8. Check guest/other-role/missing-assignment accounts, ownership changes, invalid or
   removed flight IDs, deactivated providers, and Departed/Cancelled restrictions.
9. Inspect list/forms/dialog keyboard use and layouts at 375/768/1280 pixels.

## Limitations and compatibility with PR #67

No live authenticated integration or real downstream cancellation/refund replay
was performed. Mock tests verify frontend integration contracts and guard/error
handling, not live MongoDB concurrency or payment/notification completion.
No essential backend blocker was found. Booking-history checks and the consumer
are present in current source; durable processing outcomes remain backend-owned.

The previously suspected first-login reload loop involving NotificationBell and
the API client is outside scope and unmodified. The forced-password redirect
passes controlled tests; those tests do not reproduce all live notification/auth
conditions or establish that the suspected shared bug is fixed.

PR #67 can merge independently: no profile/policy implementation file in its
remote changed-file list was edited, copied or imported. Its root page replaces
the existing placeholder when merged, while this PR's layout navigation works
with either version. The only overlapping tracked file is `AI_PROMPTS.txt`;
append-only entries may need to be concatenated if Git reports a textual conflict.
Preserve both entries. No merge was attempted.

Final handoff keeps all changes unstaged. Tracked and new-file whitespace checks
pass, the index is empty, and no environment, backend, schema, auth, public search
or teammate booking/payment file is changed.

## Manual acceptance results - 6 December 2026

| Check | Result |
|---|---|
| Flight management dashboard | PASS |
| Flight information | PASS |
| Status filters | PASS |
| Pagination | PASS |
| Flight details | PASS |
| Creation form | PASS |
| Airport validation | PASS |
| Past departure validation | PASS |
| Arrival validation | PASS |
| Cabin management | PASS |
| Cabin validation | PASS |
| Schedule editing | PASS |
| Cancellation dialog | PASS |
| Flight status restrictions | PASS |
| Provider ownership | PASS |
| Guest protection | PASS |
| Role protection | PASS |
| Responsive layout | PASS |

Total: 18/18 manual acceptance checks passed.

Results are based on manual tester confirmation.
Manual acceptance covers the read-only dashboard, form validation,
navigation, authorization and cancellation confirmation behavior.

Successful live flight creation, editing, cabin mutations and
cancellation were not verified as part of this checklist.
Successful mutation scenarios were covered by isolated automated
frontend tests.

Live downstream refund and notification completion remains unverified.
The existing forced-password-change reload issue remains outside
PR 7 scope.
