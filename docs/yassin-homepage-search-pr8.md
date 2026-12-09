# Yassin: homepage flight and hotel search (PR 8)

Implemented on 6 December 2026 on the existing
`feature/homepage-search-ui` branch. The initial working tree was clean and HEAD
matched the requested starting commit and local `origin/develop`. No branch was
created/switched, merged or rebased. Changes remain unstaged and uncommitted.

## Audit and authoritative scope

Read root/frontend instructions, `AI_RULES.md`, frontend architecture/ownership
and routing documentation, installed Next.js server/client and Form guides,
the Mandatory workbook, repository project description, Yassin's Milestone 1
assignment and the supplied Milestone 2 work split v3. Reviewed implementation
reports for PR #58 (hotel search), #63 (hotel details), #64 (flight search) and
#65 (flight details), actual merged forms/parsers/reference adapters, public search
controllers, shared fields/buttons/layout and existing regression tests. Also
inspected remote branch changed-file lists for PRs #67 and #68.

The starting homepage was a public static Server Component with metadata, hero
heading/description, working Search flights/Find a hotel links, and Flights,
Hotels, Itineraries and Community feature cards. It had no forms or search data
requests. All of that content and every original link remain. The new search area
is inserted into the existing hero, without replacing the page or redesigning the
site. The shared header/footer, authentication and notifications are unchanged.
Itinerary and blog cards retain their existing links into their owners' features;
no Nour/Eyad/Roba feature implementation was edited.

Source of business rules: `docs/requirements/Final_ SP1_Reviewed_Requirements.xlsx`,
Mandatory sheet, IDs in column A and descriptions in column D. The work split
assigns homepage/search entry work to Yassin but supplies no separate homepage
requirement ID. This PR implements entry-point coverage, not new search results,
booking, payment or inventory workflows.

| Requirement / row | Scoped coverage |
| --- | --- |
| FLT-11 / 25 | Guests/registered users enter official distinct airports, origin-local departure date and passenger counts, then reach existing flight results. Availability/status filtering remains backend/results work. |
| FLT-12 / 26 | One-way/round-trip, return date, adult/child/infant composition and optional exact cabin class reach the merged results parser unchanged. Booking/DOB/fare calculation is not implemented here. |
| HTL-11 / 45 | Official city or country, compatible when both supplied, valid stay dates, positive whole guests/rooms (rooms default 1) reach hotel results. Combined occupancy and whole-stay availability remain backend responsibilities. |
| GEN-02 / 86 | Existing field-level messages are reused before navigation; first invalid visible control receives focus. |
| GEN-13 / 100 | Existing validators and backend enforcement remain authoritative; no validation/business-rule copies or authorization changes. |
| GEN-14..17 / 102..105 | Grouped shared controls, clear tabs/actions, preserved independent drafts, keyboard access, pending/error feedback and responsive layout/theme. |

Supporting existing behavior is preserved: FLT-02/GEN-12 official references,
GEN-06 airport-local flight-date interpretation and existing local-time results,
and PAY-04 single-currency EGP contracts. PAY-04's wording requires a single
currency; the literal EGP comes from the merged platform implementation.
FLT-15 (row 27) and HTL-12 (row 46) price/rating/sorting controls stay on results
pages and remain available in their full forms; this PR does not claim new
homepage filter requirements. No unsupported guest-per-room constraint was added.

## Reuse, rendering and accessibility

`HomeSearch` is the only new interactive island. It renders the actual
`FlightSearchForm` and `HotelSearchForm` in compact mode. Both panels stay mounted
and the inactive one uses native `hidden`, retaining independent uncontrolled
input drafts and per-search error state. No hotel form fields are collected by a
flight submission or vice versa.

The existing forms gain optional `compact`, `onSubmit` and `submitting` props:
compact mode omits price/rating/sort controls and the results-page Clear search
link. Defaults preserve the original full controls, native GET behavior, native
validation and existing pending feedback on `/flights` and `/hotels`. The hotel
form stays a Server Component in its original results-page usage; importing it
from the homepage client island makes only that usage part of the client graph.
No shared UI primitive was changed.

`searchFormParams` preserves repeated fields for the existing parsers to reject.
The homepage adapters call `parseFlightSearch`/`parseHotelSearch` with the same
official reference adapters and serialize only their successful query objects
through `routes.flights`/`routes.hotels`. Page is omitted to start a fresh search
at one. No query parser, reference dataset or route helper was modified.

Home custom submission prevents Next Form's default navigation, validates once,
and uses `router.push` inside a React transition for the validated URL. A ref
blocks same-turn repeated submissions; busy buttons/tabs prevent repeat actions
while pending. The guard resets when the transition settles, including browser
Back recovery. Results pages still parse the generated URL and make their normal
public `serverFetch` reads; home makes no search API call itself. Next can show
the existing results loading boundary immediately instead of keeping the home
busy button visible. Both paths provide loading feedback.

Tabs have `tablist`/`tab`/`tabpanel` roles, linked unique IDs, `aria-selected`,
roving tabIndex and automatic selection/focus for Left/Right (wrapping), Home and
End. Buttons support native Enter/Space. Tab enters only the active panel's
controls. Shared fields retain labels, required indicators, described-by hints,
inline alerts and invalid-state attributes. Each form also has an accessible name.

The homepage remains statically prerendered; the production build reports `/` as
static and `/flights`/`/hotels` as dynamic. The split recommends dynamic SSR for
home, whereas the explicit PR 8 request asks to preserve the existing strategy
where possible. Static rendering is retained because this page needs only stable
references/empty controls, not inventory or request-specific data. HTML includes
the form controls and original content; existing absolute title is retained and
a search-specific description added. No request cookies or authentication check
were introduced. The global client header still handles authentication normally.

No build-time hotel date minimum is baked into static home. Its date minimum is
left empty, while submit-time validation uses fresh UTC today; the results page
retains its request-time native date minimum. Flight validation uses fresh today
in the departure airport's IANA zone. Date-only values are preserved as strings,
not converted in the browser's timezone. Without JavaScript, the original links
remain usable and the flight form falls back to GET/results validation; tab
switching and the inline homepage validator require hydration.

## Actual URL contracts

Flight entry fields:

```text
/flights?departureAirport=CAI&arrivalAirport=DXB&departureDate=2099-01-15
&tripType=round-trip&returnDate=2099-01-17&adults=2&children=1&infants=1
&cabinClass=Premium+Economy&sortBy=price&sortOrder=asc&currency=EGP
```

`tripType` is `one-way` or `round-trip`. Cabin is empty/omitted for Any cabin or
exactly Economy, Premium Economy, Business, First. Return date is required for
round-trip, cannot precede departure and is disabled/excluded from FormData when
one-way is selected. A supplied stale one-way return still fails the unchanged
parser. Airports, dates, all three passenger counts and cabin survive navigation.
At least one adult, whole nonnegative child/infant counts, infants <= adults and
the existing nine-traveller booking-flow limit are reused unchanged. The latter
is a current integration limit, not a new workbook rule. Real calendar dates and
origin-local past-date rejection come from the merged parser.

Hotel entry fields:

```text
/hotels?cityId=cairo&countryCode=EG&checkInDate=2099-01-15
&checkOutDate=2099-01-17&guests=4&rooms=2
&sortBy=price&sortOrder=asc&currency=EGP
```

City or country (or both when compatible) is accepted. Check-in/check-out must
be real calendar dates; check-in cannot precede UTC today and check-out must be
strictly later. Guest/room counts are positive safe integers. `checkInDate` and
`checkOutDate` are search names; booking-only `checkIn`/`checkOut` are not used.
No selected room IDs or booking guest assignments are manufactured. Empty optional
values are omitted by the successful query. Sort/currency values in these URLs
are the existing parser defaults, not additional homepage fields.

## Verification actually executed

Commands below ran in `frontend/`. Tests use only pure code or controlled HTTP
responses. Production SSR requests use a random loopback mock backend. The new
browser harness intercepts `/api` **before** Next's build-time rewrite and aborts
all other-origin browser requests. It does not connect to MongoDB or start the
real application backend. All recorded requests in the new browser suite are GET;
no booking/hold/payment/refund endpoint is requested. The guest auth read is mocked.
No database fixture, seed, account or shared record was created or changed.

| Exact command | Final result |
| --- | --- |
| `npm run typecheck` | Pass. |
| `npm run lint` | Pass, including final new browser-test edits. |
| `npm run build` | Pass; static home and dynamic results preserved. |
| `node --test --test-isolation=none tests/home-search.test.mjs` | 13/13 pass. |
| `node --test --test-isolation=none tests/home-search-ui.test.mjs` | 17 substantive SSR/browser scenarios pass; Node reports 18 including parent. |
| `node --test --test-isolation=none tests/flight-search.test.mjs tests/hotel-search.test.mjs` | 27/27 pass (19 flight + 8 hotel). |
| `node --test --test-isolation=none tests/flight-search-render.test.mjs` | 10 subtests including browser pass; Node reports 11 including parent. |
| `node --test --test-isolation=none tests/hotel-search-render.test.mjs` | 7 subtests pass; Node reports 8 including parent. |
| `node --test --test-isolation=none tests/hotel-details-query.test.mjs` | 4/4 pass. |
| `node --test --test-isolation=none tests/flight-details.test.mjs` | 7/7 pass. |
| `node --test --test-isolation=none tests/flight-booking-contract.test.mjs` | 3/3 pass; actual existing booking forms rendered only, never submitted. |
| `git diff --check` (repository root) | Pass; new-file whitespace also checked separately without staging. |

Total final successful runs: **88 substantive tests, 91 including three enclosing
Node test parents; 0 failures, 0 skips, 0 cancelled**. No backend suite was needed
because backend code/contracts were unchanged. Existing Node module-type warnings
in two pure TS regression files are unchanged and did not fail their tests.

Browser commands use the existing runtime Playwright and installed Edge, without
installing a dependency or browser:

```powershell
$env:PLAYWRIGHT_MODULE = 'C:\Users\Yassin\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\node_modules\playwright'
node --test --test-isolation=none tests/home-search-ui.test.mjs

$env:FLIGHT_BROWSER_MODULE = 'file:///C:/Users/Yassin/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs'
$env:FLIGHT_BROWSER_CHANNEL = 'msedge'
node --test --test-isolation=none tests/flight-search-render.test.mjs
```

The new suite defaults `PLAYWRIGHT_CHANNEL` to `msedge`; set it to another
installed supported channel if needed. Pure homepage tests use the existing TS
test loader plus a test-only resolver for the exact reference JSON import; no
application/reference/shared-loader changes were needed.

Initial sandbox build compiled then stopped at worker `spawn EPERM`; the permitted
rerun passed. Initial test-harness failures were fixed: Node needed the alias JSON
resolver, a result-text assertion needed the actual combined airline/number text,
and the pending test needed to accept the prefetched loading boundary and wait
for result data before counting requests. Subsequent full runs passed. These were
not worked around by changing existing search/results/booking behavior.

Coverage includes initial static HTML/SEO/content, public guest access, both modes,
required-field focus/feedback, core invalid searches, actual parser-accepted one-way/
round-trip/hotel URLs, stale return exclusion, passenger/cabin/destination/count
preservation, separate drafts/errors, keyboard tabs, guarded submission, loading,
browser Back and the full existing hotel results filters/GET form. Actual result
pages render fixture data, establishing that their unchanged server parsers accept
the new generated URLs. The browser timezone is Honolulu to avoid relying on the
workstation's timezone; explicit airport/UTC boundary tests also pass.

Responsive checks cover both tabs at **375, 768 and 1280 pixels**, assert no
horizontal overflow, and inspect labels, control wrapping, cards and retained
content. All six screenshots were reviewed. They are kept only in ignored
`frontend/.next/pr8-screenshots/`; no screenshot asset/dependency is added to source.
This is controlled headless Edge verification, not live authenticated testing or
an exhaustive cross-browser/accessibility certification.

## Changed files

- `frontend/src/app/page.tsx`: insert search island and SEO description; preserve
  hero, original navigation links and all feature cards.
- `frontend/src/components/home/home-search.tsx`: accessible tabs, independent
  drafts/errors, parser-based submission, loading and duplicate guard.
- `frontend/src/lib/home-search.ts`: existing-parser adapters, FormData handling,
  initial values and validated results URLs.
- `frontend/src/components/flights/flight-search-form.tsx`: optional compact mode,
  accessible form name and homepage submit/busy integration; defaults unchanged.
- `frontend/src/components/hotels/hotel-search-form.tsx`: same optional integration
  while retaining original Server Component usage on results.
- `frontend/src/components/hotels/search-submit.tsx`: merge optional parent busy
  state with existing form pending state.
- `frontend/tests/home-search.test.mjs`: pure entry/actual-parser contract checks.
- `frontend/tests/home-search-ui.test.mjs`: production SSR and controlled browser
  integration, accessibility/responsive and reused-hotel-form regressions.
- `docs/yassin-homepage-search-pr8.md`: this implementation/verification report.
- `AI_PROMPTS.txt`: append-only PR 8 material prompt record; original bytes retained.

## Manual acceptance checklist

Use your normal frontend at `http://localhost:3001`; prefer the controlled browser
suite above for deterministic populated results. Real search GETs invoke existing
backend behavior; this task did not run live APIs or background jobs. Do not create
shared fixtures/accounts or proceed into booking/hold/payment merely to verify
homepage navigation.

1. Open `/` as a guest. Confirm original heading, both quick links, all four feature
   cards and the new Flights/Hotels search tabs. Search must not require login.
2. Submit the blank flight form; inspect inline errors/focus. Enter CAI/DXB and
   future departure/return dates, adults 2, children 1, infants 1, Premium Economy.
   Test identical airports, past departure, missing/reversed return and infants > adults.
3. Submit round-trip; inspect `/flights` query/results for both dates, trip type,
   airports, counts and cabin. Back to home, change to one-way and submit: no
   `returnDate` may appear in the URL or search request. Stop at search results.
4. Fill a flight draft, switch to Hotels and enter Cairo/EG, future valid stay,
   four guests/two rooms. Switch back and forth; both drafts must remain independent.
5. Test no hotel destination, mismatched city/country, past/reversed/same-day dates,
   zero/fractional guests/rooms. Submit valid criteria and inspect `/hotels` for
   `cityId`, `countryCode`, `checkInDate`, `checkOutDate`, `guests`, `rooms`.
6. Confirm full price/rating/sort controls and Clear search still work on the existing
   results pages. Home intentionally shows only core search fields.
7. Use Tab, Left/Right, Home/End, Enter/Space and verify the selected panel/focus.
   Observe pending/results loading, repeated-click protection and Back/re-submit.
8. Check both tabs and unchanged homepage content at 375/768/1280 pixels. Validate
   actual availability using suitable existing data only if separately needed.

## Limits and compatibility

No essential dependency blocker was found. Availability, live data correctness,
authentication/account behavior and real booking/payment outcomes were not tested
against the team's shared backend/database. The suspected forced-password-change
reload issue remains outside scope; no related component was touched.

Deferred flight search-to-details integration and round-trip selection persistence
remain unchanged. Exact adult/child/infant counts are retained from home to search,
but the existing booking handoff still carries only their sum. Hotel selected-room
IDs/guest intent and its existing room-preference cap remain existing integration
limitations documented in PR #63. No owner booking contract was extended.

PRs #67 and #68 can merge independently of the implementation here: no airline
profile/policy/flight/cabin file was modified or imported. The only overlapping
tracked file is the append-only `AI_PROMPTS.txt`; a future textual conflict should
retain all entries by concatenation. No merge was attempted or claimed conflict-free.

Final handoff leaves only these intended changes, all unstaged, with an empty index
and no backend, environment, schema, auth, notification or teammate feature changes.
No commit, push, PR creation, merge, rebase or shared data mutation was performed.

## Manual acceptance results - 6 December 2026

| Check | Result |
|---|---|
| Homepage rendering | PASS |
| Guest access | PASS |
| Flight and hotel tabs | PASS |
| Required field validation | PASS |
| Airport validation | PASS |
| Flight date validation | PASS |
| Passenger validation | PASS |
| One-way flight search | PASS |
| Round-trip flight search | PASS |
| Stale return date | PASS |
| Hotel destination validation | PASS |
| Hotel date validation | PASS |
| Hotel guest and room validation | PASS |
| Hotel search navigation | PASS |
| Independent drafts | PASS |
| Existing search filters | PASS |
| Keyboard accessibility | PASS |
| Loading and repeated submission | PASS |
| Responsive design | PASS |

Total: 19/19 manual acceptance checks passed.

Results are based on manual tester confirmation.
The checklist covers homepage search entry, validation,
navigation, accessibility and responsive behavior.

No booking creation, payment processing or shared database
mutations were included in this acceptance checklist.

Live availability correctness and end-to-end booking outcomes
remain outside this PR's verification scope.

Static homepage rendering was deliberately preserved.
The existing search results pages remain dynamic.

Deferred search-to-details integration, round-trip selection
persistence and booking handoff limitations remain outstanding.
