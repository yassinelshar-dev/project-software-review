# Public hotel details (PR 2)

## Current verification: 5 December 2026

This section supersedes the historical notes below. The recovered implementation was preserved and integrated with merged PR 1.

### Initial preflight and review

- Branch `feature/HTL-15-hotel-details-ui`, HEAD `b0d0512fb2ce721e74a036f296a1d21b650a6fb8`, clean working tree.
- `git fetch origin` succeeded after retrying outside the sandbox, which initially denied `.git/FETCH_HEAD`. Local `develop` and fetched `origin/develop` both remained `f7f1588ca47cb85d855ea8103311fbc748884f80`.
- Initial PR comparison: 11 files, 355 insertions. No synchronization or conflict resolution was needed.
- Read repository/frontend rules, PR 1/2 notes, relevant Milestone 1 and supplied Milestone 2 v3 assignments, project rendering/AI-log guidance, and the official workbook's Mandatory rules. Installed Next.js 16.4.6 docs were consulted for page/searchParams, Link, Form, metadata and not-found behavior. Attached documents supplied context; the pasted request defined the task and restrictions.

### Changes

- Search cards now show **Details**, using `routes.hotel(id)` plus `URLSearchParams` containing only validated `checkInDate`, `checkOutDate` and `rooms`. Page-two result links also preserve the stay.
- Direct **Choose rooms** booking links remain unchanged. `hotels/page.tsx` already passes the validated query into each card; it needed no edit. Shared route helpers and Nour's existing date-free itinerary links also needed no changes.
- Availability/review retries now retain valid dates, requested rooms and both independent page values. Previously availability retry dropped both pages and review retry dropped the room page. Invalid page values recover to one.
- Removed the unconditional statement that the requested room count carries forward unchanged: the existing booking page caps its preference at 20.
- Expanded existing SSR tests for detail URLs and actual search-to-details HTTP traversal, exact availability parameters, unchanged booking links, SEO, pagination, invalid/repeated dates, independent failures and state-preserving recovery.

### Updated requirement coverage

Source: `docs/requirements/Final_ SP1_Reviewed_Requirements.xlsx`, Mandatory, requirement IDs in column A and rules in column D.

| Requirement | Status and evidence |
| --- | --- |
| HTL-02 (row 37) | Profile/description, address, official location names, amenities, photos/fallbacks, policies, rating/count, reviews and dated availability covered. Direct date-free access and hotel-specific SEO pass production SSR. Browser image-error handling remains manual. |
| HTL-15 (row 47) | All available rooms accessible through ten-row pages, with type, beds, maximum occupancy, nightly price and backend stay quote. Date validation and availability requests pass. Selection remains downstream in Hashad's booking page; **full selection/handoff compliance is not certified**, as assessed below. |
| HTL-24 (row 55) | Average guest rating/count, comments, author labels and existing hotel replies render. Shared review pagination preserves stay/room state. Backend review service sorts `createdAt: -1`. Synthetic populated/empty/error cases pass; populated live ordering was not checked this session. |
| HTL-11 / HTL-12 | Existing search validation, filters, sorting, prices, pagination and direct booking behavior preserved; both regression suites pass. |
| GEN-02 / GEN-04 / GEN-05 | Inline errors, initial/no-date, empty and unavailable states; ten-row pagination; independent pages and recoveries. |
| GEN-13 | Shared API helpers and backend remain authoritative; no authorization/pricing/backend changes. |
| GEN-14..GEN-17 | Shared UI/theme, grouped sections, responsive grids, loading boundary and recovery feedback retained. Current verification is source/SSR based; visual, keyboard and authenticated acceptance remain manual. |

Dynamic SSR, asynchronous params/searchParams, request-local hotel profile deduplication, public uncached API reads, independent section loading, existing FavouriteButton and backend-only price/quote display remain intact. Detail query parameters remain `checkInDate`, `checkOutDate`, `rooms`, `page`, `roomPage`; paired dates are optional. Date changes reset both pages. Booking-only names `checkIn`/`checkOut` are used solely for booking links.

### Booking contract and HTL-15 assessment

The current contract is `routes.bookHotel(id, { checkIn, checkOut, rooms })`. Hashad's `hotels/[id]/book/page.tsx` refreshes availability and caps the requested room preference with `Math.min(20, ...)`. Its `booking-flow.tsx` starts with no picked rooms, allows selection of one or more rooms and per-room adult/child assignment, and permits the final room count to differ from the preference. Its nested layout requires the traveller role.

Exact gaps: details has no room-selection controls and transfers no selected room IDs; searched guest count is absent from both detail and booking contracts; counts above 20 reach the booking URL but are capped there. The inspected Mandatory rules do not establish that cap. HTL-15 availability/display is covered and selection exists in the downstream owner flow. Details-page selection and room-specific handoff remain incomplete, and authenticated selection was not executed this session. Functional navigation alone does not establish full end-to-end acceptance.

Smallest compatible proposal if selection on details is required: agree an optional selected-room-ID parameter with Hashad, extend the booking helper without breaking current callers, add details selection controls, and have booking preselect only IDs still present in its freshly fetched availability. Stale selections must be reported and reservation validation must remain on the backend. An optional guest-count hint could retain search intent while actual per-room assignment stays in booking. Hashad must also reconcile the count cap with official rules. These are proposals only; no booking contract or owner implementation was changed.

### Actual command results

Commands were run from `frontend/` (details query was additionally run once from the repository root with its prefixed path):

| Command | Result |
| --- | --- |
| `npm.cmd run typecheck` | PASS: route types and TypeScript. |
| `npm.cmd run lint` | PASS; repeated after final test edits. |
| `npm.cmd run build` | Initial sandbox attempt failed fetching Google Fonts; network-enabled rerun PASS without config/font changes. `/hotels` and `/hotels/[id]` are dynamic. |
| `node --test --test-isolation=none tests/hotel-search.test.mjs` | PASS: 8 tests. |
| `node --test --test-isolation=none tests/hotel-search-render.test.mjs` | PASS: 7 subtests plus parent (8 reported). |
| `node --test --test-isolation=none tests/hotel-details-query.test.mjs` | PASS: 4 tests. |
| `node --test --test-isolation=none tests/hotel-details-render.test.mjs` | PASS: 7 subtests plus parent (8 reported). |
| `git diff --check` | PASS. |

Total: 26 substantive tests, 28 including the SSR parents. Parser suites emit the existing Node `MODULE_TYPELESS_PACKAGE_JSON` warning. SSR tests use disposable HTTP servers and in-memory GET responses, never database fixtures. They verify emitted HTML/URLs, not hydrated browser interactions. Tests follow a rendered search detail URL into room availability and inspect the resulting existing booking URL. They also cover direct/no-date access, metadata/favourite markup, room/review pagination, invalid/repeated dates, independent failures/recovery, empty rooms without booking action and malformed/missing IDs.

Both `http://localhost:3000/` and `http://localhost:3001/` probes returned `ECONNREFUSED`. No live API/fixture checks were possible. No backend was started because startup could run background jobs against shared data. The earlier T101/T102 results and 29 November visual checks below are historical, **not reverified this session**. No current browser/authentication coverage is claimed.

No shared data was changed. Protected booking `6b09ed88ef650e01a060d80e` was not accessed or modified. No credentials/environment contents were read, dependencies installed, teammate booking/auth/payment/itinerary/backend code changed, or Git submission/branch operations performed. Existing AI log entries are preserved.

### Current manual acceptance checklist

Start the existing services in your normal setup and use existing data only:

1. Search: `http://localhost:3001/hotels?cityId=cairo&checkInDate=2027-01-15&checkOutDate=2027-01-17&guests=2&rooms=1`. Click Details; confirm dates/count. Check direct Choose rooms, Back/Forward, filters, sorting and search pagination.
2. Direct: `http://localhost:3001/hotels/6afb4de84cb5e5d73beb3ff4`. Check profile/location, photos/fallback, policies, separate stars/rating/count and no-date prompt. Follow Nour's existing itinerary hotel link as well.
3. Dated: `http://localhost:3001/hotels/6afb4de84cb5e5d73beb3ff4?checkInDate=2027-01-15&checkOutDate=2027-01-17&rooms=1`. Recheck actual availability/quotes; historical T101/T102 expectations may have changed.
4. Invalid: `http://localhost:3001/hotels/6afb4de84cb5e5d73beb3ff4?checkInDate=2027-02-29&checkOutDate=2027-03-02`. Repeated: `http://localhost:3001/hotels/6afb4de84cb5e5d73beb3ff4?checkInDate=2027-01-15&checkInDate=2027-01-16&checkOutDate=2027-01-17`. Check inline errors, retained profile and no availability/booking action. Also try partial/reversed/past dates and invalid counts/pages.
5. Pagination: `http://localhost:3001/hotels/6afb4de84cb5e5d73beb3ff4?checkInDate=2027-01-15&checkOutDate=2027-01-17&rooms=1&page=2&roomPage=2`. Small fixtures may show out-of-range states; use existing populated data for real pagination. Confirm independent page state and reset after date changes.
6. IDs: `http://localhost:3001/hotels/invalid` and `http://localhost:3001/hotels/000000000000000000000000`. Check unavailable/not-found and noindex. A streamed Next.js not-found response may retain HTTP 200.
7. Booking: `http://localhost:3001/hotels/6afb4de84cb5e5d73beb3ff4/book?checkIn=2027-01-15&checkOut=2027-01-17&rooms=1`. Check guest login/return and traveller room/guest controls if authenticating. Inspect only: do not press Hold rooms and continue to payment, toggle favourites or act on the protected booking. Confirm no room is preselected.
8. Check widths 375/768/1280px, keyboard focus, form submission, loading/retry feedback and real-photo loading/error fallback using existing data. Do not create shared fixtures for coverage.

Stop after review; Git submission requires Yassin's separate approval.

## Historical implementation notes (28-29 November 2026)

Branch: `feature/HTL-15-hotel-details-ui`; base: `develop` at `a48cbd8e549be8d4fdf37f16f7715b9edc8746a8`. The branch already existed, was clean and matched develop before implementation. PR 1 was inspected read-only; none of its unmerged files was copied, merged or edited.

## Implementation and contracts

- HTL-02: public `/hotels/[id]`, hotel-specific SEO/canonical metadata, description/address/official location names, photo gallery and absent/failed-image fallback, amenities, distinct star classification and guest rating, check-in/out times and cancellation tiers.
- HTL-15: optional dates on direct access; real-date, UTC-today, paired-date and positive whole room-count validation. Valid dates call `/hotels/:id/rooms/available`; show beds, type, occupancy, nightly price and the backend totalPrice. Long room lists paginate locally by ten.
- HTL-24: `/hotels/:id/reviews?page=` displays newest-first server results, rating/count, author label (including Deleted user), comment and existing hotel response. Shared Pagination preserves stay/room-page state.
- GEN-02/04/05/13..17: inline errors, initial/empty states, independent room/review errors and retries, loading/not-found boundaries, responsive grids, shared semantic UI and authoritative backend validation. No destructive action is introduced (GEN-03).
- Existing FavouriteButton handles its own authentication and save behavior. It was not toggled during tests because shared database writes are forbidden.

The page is dynamic SSR with asynchronous params/searchParams. Public serverFetch calls omit authentication cookies and do not cache responses. React cache deduplicates the hotel profile read between metadata and the page within one request, not across users/requests. Availability and reviews use Promise.allSettled for independent recovery. Client Components are limited to image-error handling and the room-pagination adapter; the latter uses the existing shared Pagination with hrefFor on the client. Existing FreeRoom, HotelDetails, HotelReview and transitively HotelPolicy types are reused; the profile extends only its missing public fields locally. No general fetch wrapper or duplicate reference dataset was introduced.

## Query and integration

Accepted detail URL parameters: `checkInDate`, `checkOutDate`, `rooms` (default 1), `page` (reviews, default 1), `roomPage` (rooms, default 1). Dates are optional as a pair. Repeated parameters are rejected. Room-list pagination and review pagination are independent; submitting changed dates resets both.

Nour's existing `routes.hotel(id)` links work without changes and show the date form. PR 1 currently links to the same path without dates and labels the destination coming soon. After PR 1 merges, a small separate integration change should remove that label and append `checkInDate`, `checkOutDate` and `rooms` from the search to `routes.hotel(id)`, using URLSearchParams. Do not append booking-specific `checkIn`/`checkOut` names to the details URL. No PR 1 file is included here.

Booking navigation uses only `routes.bookHotel(id, { checkIn, checkOut, rooms })`. It passes neither guest counts nor room IDs. **HTL-15 selection handoff limitation:** this page displays room options, but selection of the actual room(s) and guest assignments occurs in Hashad's existing booking page; no particular room is preselected. His page also currently caps the requested room-count preference at 20. Preserving exact selected room IDs/count intent beyond that requires owner agreement, not an invented query contract. Prices and payable totals are never independently calculated here.

## Verification

Executed successfully from frontend:

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run build
node --test --test-isolation=none tests/hotel-details-query.test.mjs
node --test --test-isolation=none tests/hotel-details-render.test.mjs
```

Four query tests passed. Seven isolated production SSR subtests passed (plus their parent test): direct/no-date view, profile/SEO/policies/fallbacks; ten-room pagination/prices/booking links; invalid/repeated dates suppressing availability calls; reviews preserving query state; independent service failures and recovery; empty rooms without a booking action; invalid/missing IDs with not-found/noindex handling. These use temporary local HTTP response stubs, never MongoDB fixtures. The render suite requires a production build and sets only a non-secret API_URL in its disposable process. Initial lint and not-found checks exposed issues; those were fixed before the passing runs.

Read-only live checks: profile, availability, reviews, malformed ID (backend 400) and missing ID (backend 404). Three frontend SSR cases passed for no dates, valid dates and an invalid calendar date; a further missing-ID check confirmed the hotel-specific unavailable view and noindex handling. Next may stream a 200 response with a not-found boundary after loading UI has started; consumers should not infer availability from HTTP status alone.

The existing hotel is active in Cairo, unrated, with empty reviews and no photos. For 15–17 January 2027, T101 is absent and T102 is available: one bed, capacity two, EGP 1,500/night and backend total EGP 3,000. Policies read as 14:00 check-in / 12:00 check-out, with 7 days = 100% and 3 days = 50% tiers. No booking record, including the protected confirmed booking, was accessed directly or mutated.

After the user restored the minimized VS Code preview, browser visual checks passed at 375px, 768px and 1280px on 29 November 2026. The existing fixture's profile, missing-photo fallback, policies, date controls, room quote/card, booking link and empty reviews displayed without observed horizontal clipping. The booking link's dates/count were inspected without submitting a reservation. Real-photo loading/error recovery, authenticated favourite/booking navigation, keyboard interaction and populated live review pagination remain manual checks. Synthetic SSR verification does not prove those browser behaviors.

## Manual acceptance

1. Open `/hotels/6afb4de84cb5e5d73beb3ff4` directly. Check description, location, policies, no-photo/no-review states and date prompt.
2. Select 15–17 January 2027. Verify current availability and T102's backend quotes; T101 should remain absent if the fixture is unchanged.
3. Try a missing end date, same-day/reversed dates, past/invalid dates, repeated URL parameters and invalid rooms/pages. Check inline errors and retained profile.
4. Check `/hotels/invalid` and `/hotels/000000000000000000000000` for unavailable/not-found feedback.
5. Inspect Choose rooms and guests: dates and requested count only. If manually authenticating, inspect the existing next step without submitting any reservation, payment or hold.
6. Check widths 375/768/1280, keyboard navigation, image behavior, loading and retry states. Use only existing data for populated live pagination.

No dependencies, backend files, shared auth/payment components or teammate booking code were changed. No staging, commit, push or PR creation is authorized for this task.


## Manual acceptance results — 5 December 2026

User-reported live browser testing:

- Hotel search: Passed.
- Direct hotel details: Passed.
- Available rooms: Passed.
- Invalid date validation: Passed.
- Malformed hotel ID: Passed.
- Nonexistent hotel: Passed.
- Booking integration: Passed.
- Responsive design: Passed.

Overall: 8/8 manual acceptance checks passed.

Full HTL-15 room-selection handoff compliance remains
unverified. Payment processing was outside the test scope.
