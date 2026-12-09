# PR 5: airline moderator backend reads

Implemented for Yassin Shawr on 2026-12-05. Backend only; no frontend, schema,
index, migration, global guard, booking, payment or inventory changes.

## Initial repository verification

- Branch: `feature/airline-moderator-backend`.
- HEAD, local `develop`, local `origin/develop`, and live remote
  `refs/heads/develop`: `f7d70f6e35c7d3db179c34894a70e55ed4a5b1f7`.
- Working tree initially clean. The first remote query failed because the sandbox
  proxy was unreachable; the read-only retry outside the sandbox succeeded.
- Read root `AGENTS.md`, `AI_RULES.md`, Yassin's Milestone 1 split (pages 3–4),
  Milestone 2 split v3 (pages 1–2), and the supplied project description's relevant
  API/frontend/AI-log sections. Document workflow instructions were treated as
  reference material; the pasted PR 5 request controls this task's scope.
- The latest split explicitly identifies the missing own-flight list as Yassin's
  backend prerequisite for the airline dashboard. Its older PR-status snapshot
  was not used as current repository state.

## Verified requirements

Source: `docs/requirements/Final_ SP1_Reviewed_Requirements.xlsx`, **Mandatory**
sheet. The following wording is copied from its requirement-description cells.
These endpoints support the existing workflows; this PR does not reimplement or
claim to independently verify every mutation described below.

| ID / row | Exact wording |
| --- | --- |
| ACC-13 / 12 | The system shall allow an admin to create a hotel or airline moderator account (name, email, role) linked to exactly one hotel or airline, with a temporary password set by the admin. The moderator must change the password on first login. |
| ACC-15 / 14 | The system shall allow an admin to suspend and reactivate a moderator account (a suspended moderator cannot log in) and, separately, to deactivate and reactivate a hotel or airline. A deactivated provider's listings are hidden from search and cannot be booked; existing Confirmed bookings remain valid. Affected parties receive an in-app notification. |
| FLT-01 / 17 | The system shall allow an admin to create an airline profile and an airline moderator to edit their airline's profile (name, code, logo). |
| FLT-03 / 19 | The system shall allow an airline moderator to create a flight with flight number, departure and arrival airports, and departure and arrival date-times entered in each airport's local time and stored in UTC. It shall reject identical airports, an arrival not after departure (compared in UTC), a departure in the past, and a duplicate flight number for the same airline on the same departure date. |
| FLT-04 / 20 | The system shall allow an airline moderator to define cabin categories per flight from the fixed set {Economy, Premium Economy, Business, First}, each used at most once per flight, with a seat count (whole number, >0), price (>0), free baggage allowance (bag count) and maximum weight (kg) per bag. |
| FLT-05 / 21 | The system shall allow an airline moderator to edit departure/arrival times, cabin prices and cabin seat counts of their own Scheduled flights. Airports cannot be changed once the flight has any booking. Seat counts cannot be reduced below seats already booked or held. Price changes do not affect existing bookings. Any time change sends an in-app notification to passengers with Confirmed bookings. |
| FLT-06 / 22 | The system shall allow an airline moderator to cancel a Scheduled flight after confirmation. The flight becomes Cancelled and is hidden from search; all its Confirmed bookings become Cancelled with a 100% refund (PAY-03); pending seat holds are released; passengers receive an in-app notification. |
| FLT-08 / 23 | The system shall allow an airline moderator to define a price per extra bag (>0) and a maximum number of extra bags per passenger (>=0). Each extra bag has the same maximum weight as the cabin's free baggage allowance. |
| FLT-09 / 24 | The system shall allow an airline moderator to define cancellation tiers, each with a unique days-before-departure threshold (integer >=0) and a refund percentage (0-100%). The refund for a cancellation uses the tier with the highest threshold not exceeding the days remaining; if no tier applies, the refund is 0%. |
| FLT-11 / 25 | The system shall allow a guest or registered user to search flights by selecting a departure airport, arrival airport, departure date (local date at the departure airport) and number of passengers; list Scheduled flights of active airlines on that date whose available seats (total - booked - held) are sufficient; allow the user to select a flight and cabin category to continue; or show "no flights found" when no match exists. |
| GEN-05 / 89 | The system shall paginate every list longer than 10 rows (page size 10). |
| GEN-06 / 90 | The system shall show flight times in each airport's local time zone. |
| FLT-30 / 96 | Flights shall have a status of Scheduled, Cancelled or Departed. A flight becomes Departed once its departure time has passed; only Scheduled flights are searchable, editable or bookable. |
| PAY-04 / 98 | All flight and hotel prices, payments and refunds shall use a single platform currency. |

There is no workbook requirement prescribing the literal `/mine` route names or
additional management-list filters. These are supporting endpoints requested for
the assigned frontend workflow. EGP comes from the existing platform constant,
not from an invented workbook currency value.

## Existing functionality reused

- Global `AuthGuard`, `RolesGuard`, `@Roles`, `@CurrentUser`, cookie authentication,
  `AuthenticatedUser`, validation pipe and `AllExceptionsFilter`.
- `ModeratorAssignmentsService.findByModerator()` and `assertCanManage()`.
  Admin creation already verifies provider existence and persists the assignment.
- `AirlinesService.get()` and `policy()`, existing Airline/AirlinePolicy schemas,
  existing response DTOs, and cancellation-tier field names.
- `PaginationQueryDto`, `paginate()` (including its `_id` tie-breaker),
  `ApiPaginatedResponse`, `validatePage()` and fixed page size 10.
- Existing FlightStatus values, airport reference model, `localDateTime()`,
  CabinInventory counters, fare/baggage fields and response DTOs.
- Hotel `GET /hotels/mine` is an assignment-resolution reference; it returns only
  `{ hotelId }` and does not supply equivalent airline functionality. No other
  existing own-airline or own-flight management endpoint was found in the targeted
  controllers/services. The airline frontend currently has a placeholder, rather
  than a competing management response contract.

## Authorization and errors

Both new routes use `@Roles(UserRole.AIRLINE_MODERATOR)` without `@Public()`.
Admins, travellers and hotel moderators receive 403. The global guard reads the
current user record, not a JWT role claim. Existing session validity, account
suspension/deactivation and forced password-change checks apply unchanged.

`AirlinesService.assigned(user)` reads the server-side assignment, requires the
airline provider type, reuses `assertCanManage()` for role/ID/ownership validation,
and verifies that the assigned airline exists. A client provider ID is never used
to choose an airline. Each flight page and its count share the same airline filter;
related cabins are loaded only for the returned owned flight IDs.

Provider deactivation and account suspension are separate (ACC-15). An active
moderator can read their deactivated airline's profile and management records;
these endpoints do not call public-search eligibility or `assertActive()`. They
report stored currency/status without rewriting legacy data. Existing mutation
and booking restrictions remain authoritative.

| Condition | HTTP / existing code |
| --- | --- |
| Missing/invalid access cookie | 401 `AUTH_REQUIRED` |
| Expired/missing/mismatched session | 401 `SESSION_EXPIRED` |
| Wrong current account role | 403 `INSUFFICIENT_ROLE` |
| Suspended/deactivated/deleted account | 403 `ACCOUNT_SUSPENDED` / `ACCOUNT_DEACTIVATED` |
| Forced password change pending | 403 `PASSWORD_CHANGE_REQUIRED` |
| Missing assignment or hotel assignment | 403 `NOT_ASSIGNED_PROVIDER` |
| Assignment changed during ownership verification | Existing helper rejects with 403 `NOT_ASSIGNED_PROVIDER` |
| Malformed assigned provider identifier | 400 `INVALID_ID` |
| Deleted/nonexistent assigned airline | 404 `NOT_FOUND`, `Airline not found` |
| Invalid flight query | 400 `VALIDATION_FAILED`, with field details where applicable |

Errors retain `{ statusCode, error, code, message, details?, path, timestamp }`.
Neither read service writes catalogue data, policies or inventory. Normal existing
authentication still touches valid sessions and may revoke inactive-account
sessions; that shared behavior is unchanged.

## GET /api/airlines/mine

No query parameters are consumed. An extra `airlineId` has no effect, consistent
with existing routes that have no query DTO. The static handler precedes `:id`.

Synthetic response:

```json
{
  "_id": "64b000000000000000000001",
  "name": "Synthetic Air",
  "code": "SA",
  "logoUrl": null,
  "currency": "EGP",
  "status": "active",
  "policy": {
    "airlineId": "64b000000000000000000001",
    "extraBagPrice": 250,
    "maxExtraBags": 2,
    "cancellationTiers": [{ "daysBefore": 7, "refundPercentage": 80 }]
  }
}
```

The actual profile schema contains name/code/logoUrl/currency/status, with no
address, contact or description fields. Only these profile fields and the ID are
returned. Policy absence is `policy: null`, matching existing policy retrieval;
no upsert/default policy is created. An existing policy can contain
`extraBagPrice: null`, `maxExtraBags: 0`, `cancellationTiers: []`; these stored values
are preserved. Tier ordering is preserved. Internal fixture keys, version fields,
timestamps and unrelated policy properties are excluded explicitly.

## GET /api/flights/mine

| Parameter | Contract |
| --- | --- |
| `page` | Optional positive integer; default 1. Must also produce a safely representable pagination offset. |
| `status` | Optional exact enum: `Scheduled`, `Cancelled`, `Departed`. |

Unknown parameters (including `airlineId`, `pageSize` or unsupported filters),
invalid status values and malformed page values return 400. Size is always 10.
Sorting is `departureTime DESC, _id ASC`. Pages beyond the last return empty
items with the actual requested page and scoped totals. Zero matches produce
`totalItems: 0`, `totalPages: 0`.

Synthetic response (one of one matching flight):

```json
{
  "items": [{
    "_id": "64b000000000000000000101",
    "airlineId": "64b000000000000000000001",
    "flightNumber": "SA101",
    "departureAirport": "CAI",
    "arrivalAirport": "DXB",
    "departureTime": "2099-12-01T08:00:00.000Z",
    "arrivalTime": "2099-12-01T10:00:00.000Z",
    "departureDate": "2099-12-01",
    "status": "Scheduled",
    "origin": { "_id": "CAI", "name": "Synthetic CAI", "iataCode": "CAI", "cityId": "cai", "countryCode": "EG", "timeZone": "Africa/Cairo" },
    "destination": { "_id": "DXB", "name": "Synthetic DXB", "iataCode": "DXB", "cityId": "dxb", "countryCode": "AE", "timeZone": "Asia/Dubai" },
    "departureLocal": "2099-12-01T10:00:00",
    "arrivalLocal": "2099-12-01T14:00:00",
    "currency": "EGP",
    "cabins": [{
      "_id": "64b000000000000000000201",
      "flightId": "64b000000000000000000101",
      "cabinClass": "Economy",
      "seatCount": 10,
      "bookedSeats": 3,
      "heldSeats": 2,
      "seatsRemaining": 5,
      "price": 1234.56,
      "freeBaggage": 1,
      "maxBagWeightKg": 23
    }]
  }],
  "meta": { "page": 1, "pageSize": 10, "totalItems": 1, "totalPages": 1 }
}
```

Airport identifiers are retained even if a reference is missing. Missing airport
objects and their associated local times are null. Missing cabins produce `[]`.
Local timestamps are wall times paired with the corresponding airport IANA zone;
UTC timestamps remain available. Cabin order is price ascending, `_id` ascending.
Fares are stored backend values, not traveller-specific booking quotes.

One page performs one flight find/skip/limit, one scoped count, one cabin query
bounded to up to 10 flight IDs, and one airport query bounded to up to 20 codes.
The schema limits cabins to the four unique fixed categories per flight. Empty
pages skip both relation queries. No passenger, booking, payment, event, user,
inventory-revision or lifetime-booking-counter data is returned.

### Status and inventory

The existing `markDeparted()` updates all overdue Scheduled flights and runs on a
30-second worker as well as public search/details paths. New management reads
never invoke it. A single captured request timestamp defines effective status:

- Scheduled with departure strictly after the timestamp: Scheduled.
- Scheduled with departure at/before the timestamp: Departed in the response.
- Cancelled remains Cancelled, including after its departure time.
- Persisted Departed remains Departed.

Scheduled filtering adds the future cutoff; Departed filtering includes persisted
Departed OR expired Scheduled. Count and find use the same filter/cutoff, so a
worker-delayed transition does not hide records or produce inconsistent filtered
totals. Nothing is persisted by this projection. Concurrent catalogue changes can
still move records between requests; pagination is not a transactional snapshot.

Cabin availability reuses `max(0, seatCount - bookedSeats - heldSeats)` from public
details (FLT-11 and existing FLT-22 inventory definitions). Over-capacity legacy
data displays zero remaining, without repairs. No holds are released or bookings,
inventory, refunds, cancellations or payments changed.

## Verification actually executed

All commands below run from `backend/` unless indicated otherwise.

| Command/check | Actual result |
| --- | --- |
| `npm run build` | Pass, including new DTOs/controllers/services. |
| `npm run lint` | Pass, type-aware oxlint. |
| `npm test` | 31 files, 201 tests passed, including new 11 unit cases and existing catalogue, airline logo, hotel, guards/ownership and flight trip-rule regressions. Initial sandbox invocation could not start Vite (`spawn EPERM`); the same command passed outside the sandbox. Logged SMTP/Stripe/refund warnings/errors were expected mocked error-path tests, not failed tests or live calls. |
| `node --test --test-isolation=none test/airline-moderator-read.e2e.mjs` | 17 tests passed using real Nest HTTP routing, production guards/validation/filter/Swagger and isolated model/auth/session mocks. No DB connection or lifecycle worker. |
| `node --test test/airline-moderator-read.e2e.mjs` | Initial default child-process mode blocked by sandbox `spawn EPERM`; same-process mode above passed. |
| `node node_modules/typescript/bin/tsc --noEmit --incremental false -p tsconfig.json` | Fails only with existing TS2554 and TS2339 at `src/users/schemas/object-id-fields.spec.ts:19`. There is no package.json typecheck script. |
| Baseline TypeScript API check | Same two diagnostics reproduced using tracked HEAD source roots and HEAD contents for all modified source files. No baseline files or Git state changed. These errors predate PR 5 and were left intact. |
| `git diff --check` (repository root) | Pass. |

HTTP coverage includes both endpoints' absent/invalid cookie, mismatched/expired
session, deleted/deactivated/suspended user, forced password change, all other
roles, current DB role overriding stale JWT role/provider claims, assignment
changes, missing/wrong-type/malformed/deleted provider, deactivated provider reads,
profile/policy fields and absent policy, spoofed IDs, database pagination and
counts, 23-record page boundaries, empty results, all statuses, the exact departure
boundary, shared filter scoping, stable ordering, held/booked seat calculations,
raw decimal fares, missing airports/cabins and explicit private-data exclusion.

Route regressions verify actual `/airlines/mine`, `/flights/mine`, public
`/flights/search`, valid public `/:id` dispatch and invalid-ID pipes. The public
service methods are stubbed only for the dispatch regression to avoid the existing
global status write. Mutation endpoints' implementations are unchanged. Existing
unit regressions pass; existing database-backed mutation E2E suites were not run.

No authenticated live test was performed. No credential/environment file was read,
no shared service was started, and no shared data or test accounts were created.

## Exact manual acceptance steps

Use an already-running normal backend and existing accounts/data. Do not create
fixtures, alter assignments/status/policies, or perform any mutations just to test
this PR. If a listed data condition is unavailable, leave that case unverified;
automated isolated coverage already tests it. Authenticate normally yourself;
never paste cookies/tokens/credentials into tools or this document.

1. Open `http://localhost:3000/api/docs`. In your existing signed-in airline
   moderator browser session (after any required first-password change), execute
   **GET /api/airlines/mine**. Expect 200 and your assigned airline ID, profile,
   currency/status, logo URL/null and existing policy/null. Compare only with your
   known provider data. Confirm there is no fixture key, version or user data.
2. Execute **GET /api/flights/mine** without query parameters. Expect page 1,
   size 10, only that airline's flights and scoped totals. Inspect cabin prices,
   booked/held/remaining seats and UTC/local timestamps with airport zones.
3. If there are more than 10 flights, execute with `page=2`; verify the next IDs,
   fixed size and same scoped totals. Execute an out-of-range page; expect empty
   items and retained totals. An existing empty airline should return 0 pages.
4. Execute with `status=Scheduled`, `Cancelled`, and `Departed` individually.
   Every returned item must match. Expired Scheduled storage records appear as
   Departed; Cancelled is preserved. Compare metadata with available owned data.
5. Execute flight reads with `page=0`, `page=1.5`, `status=scheduled` and
   `airlineId=<another-id>`; expect 400. A query-supplied airlineId on the profile
   route is ignored and cannot select another provider.
6. In an existing second airline moderator session, execute both reads and verify
   that only its assignment is returned. Use an existing missing-assignment or
   deactivated-provider account only if already available; expect the documented
   403/200 respectively. No assignment/status changes are needed for acceptance.
7. Use a private browser with no login: both reads must give 401. Existing
   traveller, hotel moderator and administrator sessions must receive 403.
   Existing suspended/deactivated/pending-password-change accounts are restricted
   by the existing guard; do not suspend anyone or reset passwords for testing.
8. Verify the new Swagger response/query schemas and unchanged public route names.
   Do not call existing public `/flights/:id` or `/flights/search` as a supposedly
   mutation-free live test: they already invoke global `markDeparted()`.

## PR 6 profile and policy integration

- Use the existing `requireRole(AIRLINE_MODERATOR)` layout and `serverFetch` for
  dynamic SSR reads; use shared `apiFetch` for existing write actions. Never store
  tokens or fetch another provider ID supplied by a URL/query.
- Initialize from `GET /airlines/mine`; its `_id` supplies the existing paths:
  `PATCH /airlines/:id`, `PUT /airlines/:id/baggage-policy`, and
  `PUT /airlines/:id/cancellation-policy`.
- Profile writes accept `name`, `code`, `logoAssetId`, not `logoUrl` or currency.
  Existing upload flow returns an asset `id` from `POST /uploads`; use that ID as
  `logoAssetId`. Logo reads return `logoUrl`, not an upload asset ID.
- Baggage writes use `{ extraBagPrice, maxExtraBags }`. Free bags and maximum
  weight belong to each cabin. Cancellation reads use `policy.cancellationTiers`;
  existing writes use `{ tiers: [{ daysBefore, refundPercentage }] }`.
- Treat `policy: null` as unconfigured, not a newly created zero-refund policy.
  Refresh `/mine` after saving; mutation responses keep their existing shape.

## PR 7 flight and cabin integration

- Read `/flights/mine?page=...&status=...`; build pagination from `meta`. Render
  all three statuses. Pair local wall times with `origin/destination.timeZone`;
  if a reference is missing, display the original airport ID and UTC timestamp.
- Display backend cabin `price`, currency and inventory counters directly. Do not
  compute fares or submit booked/held/remaining counters in mutation bodies.
- Use existing `POST /flights` with the resolved airline ID, existing
  `PATCH /flights/:id`, `POST /flights/:id/cancel` with `{ confirmed: true }`,
  `POST /flights/:id/cabins`, and `PATCH /flights/:id/cabins/:cabinId`.
- Only effective Scheduled records should expose edit/cancel actions. Backend
  validation remains authoritative if departure, capacity or booking history
  changes after rendering. Handle 400/403/404/409 and refresh after writes.
- Flight number and airline cannot be patched with the existing DTO. Airport
  changes with any historical booking are rejected. List payload intentionally
  omits lifetime booking counts; handle edit rejection rather than inferring
  booking history from current seats.
- Link each owned flight to `routes.airlineFlightBookings(id)`; Omar's booking and
  passenger endpoints remain separate and have not been changed or copied.

## Remaining gaps and limitations

- The two requested read prerequisites are implemented. No additional missing
  required backend CRUD endpoint was identified for PR 6/7 in this targeted review.
- Logo removal has no existing explicit contract; replacement is supported.
  If removal is required by the frontend design, agree a separate change first.
  The existing logo resolver documents an attach/profile-write consistency gap
  if the later profile save fails. It was not altered in this read-only PR.
- Existing mutation Swagger text still mentions pending upload/history adapters.
  The upload resolver and Omar's history-reader binding are present in the actual
  modules; those old descriptions are not evidence that adapters are missing.
- Mock HTTP coverage does not establish live authenticated connectivity or actual
  Mongo query performance. No new index was needed or introduced. Large-catalogue
  count/offset performance has not been benchmarked against the shared database.
- Root TypeScript checking including existing specs still has the two baseline
  errors above. Production build and all unit tests pass.
- No staging, commit, push, PR, branch switch, rebase, reset or cherry-pick was
  performed. All changes are left local for Yassin's review.


## Manual acceptance results - 5 December 2026

User-reported live backend testing:

- Swagger endpoints: Passed.
- Guest airline access (401): Passed.
- Guest flight access (401): Passed.
- Own airline profile (200): Passed.
- Airline policy data: Passed.
- Own flight list (200): Passed.
- Pagination: Passed.
- Scheduled status filter: Passed.
- Departed status filter: Passed.
- Cancelled status filter: Passed.
- Invalid page (400): Passed.
- Invalid status (400): Passed.
- Ownership override protection: Passed.
- Unauthorized role protection (403): Passed.
- Cabin inventory and fares: Passed.

Overall: 15/15 user-reported manual acceptance checks passed.

Exact response bodies and fixture IDs were not recorded.
Database-backed mutation E2E testing remains outside scope.
Cross-airline isolation is covered by isolated HTTP tests.

Two pre-existing TypeScript diagnostics remain in
backend/src/users/schemas/object-id-fields.spec.ts.
Both were reproduced against the original HEAD source.
Backend build, lint and automated tests passed.
