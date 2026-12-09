# Yassin: hotel search PR 1

Branch: `feature/HTL-11-hotel-search-ui`
Base: `a48cbd8e549be8d4fdf37f16f7715b9edc8746a8` (develop; fetched and fast-forward-only pull on 28 November 2026 found no newer changes).

## Scope and rendering

Implements public `/hotels` for HTL-11 and HTL-12, using the existing backend search and Hashad's booking entry point. Async `searchParams` make the page dynamic SSR. Public reads use `serverFetch` with `auth: false` and `cache: "no-store"`, so search results are refreshed without sending login cookies.

The reusable `HotelSearchForm` is a Server Component using Next Form's GET navigation. Its small submit-button Client Component shows pending feedback. A route loading boundary handles navigation. Form submission omits `page`, resetting pagination to one; shared Pagination links retain every validated search criterion.

The reference-data adapter imports Nour's existing official JSON snapshot without copying, relocating or modifying it. Any future shared relocation needs owner coordination. Hotel catalogue response/query types are separate from booking contracts.

## Requirement coverage

| Requirement | Implementation |
| --- | --- |
| HTL-11 | Official city/country selection, compatibility validation, real dates, UTC-today boundary, positive whole guest/room counts, default one room, fresh backend availability and booking entry |
| HTL-12 | Inclusive minimum/maximum nightly-price filters, minimum rating from 1 to 5, price/rating sorting in both directions, URL persistence |
| GEN-02 | Inline URL and backend field errors; malformed/repeated parameters rejected before API calls |
| GEN-03 | No destructive actions are introduced |
| GEN-04 | Initial, no-results and out-of-range-page states |
| GEN-05 | Existing fixed-size backend pagination and shared Pagination; first-page recovery |
| GEN-13 | Backend remains authoritative; no backend guards or business logic changed |
| GEN-14..17 | Shared fields/cards/layout/feedback, semantic theme, metadata, pending/loading/retry feedback and responsive layout |
| PAY-04 | EGP requests; display backend quotes through formatMoney without calculating reservation prices |

`pricePerNight` is labelled the cheapest qualifying room's nightly price. `cheapestQualifyingRoomStayPrice` is labelled the stay price for that room, not a multi-room reservation total. Star classification and average guest rating are displayed separately.

## Booking and detail boundaries

Booking links use `routes.bookHotel(id, { checkIn, checkOut, rooms })` without changing the helper or Hashad's booking components. The current contract carries neither searched guest count nor selected room IDs. Users choose rooms and assign guests in the existing next step.

Links to `routes.hotel(id)` are explicitly labelled `Details (coming soon)` and have prefetch disabled. Public hotel details are not implemented in this PR and currently remain an unavailable destination. Booking links also disable prefetch; testing did not create any reservation or hold.

Flight search, airline inventory/policies, authentication, payments and the FLT-12 booking discrepancies are outside this PR. The protected confirmed hotel test booking was never accessed directly or mutated.

## Verification

Commands from `frontend/`:

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run build
node --test --test-isolation=none tests/hotel-search.test.mjs
node --test --test-isolation=none tests/hotel-search-render.test.mjs
```

The parser suite covers initial state, destination rules, duplicate parameters, real dates/UTC today, unsafe counts/pages, fractional price preservation, invalid filters and currency. The render suite requires a completed production build. It starts temporary local HTTP servers with synthetic API responses in memory, never MongoDB fixtures; it verifies ten cards, full pagination and booking URLs, second-page results, request suppression for invalid input, backend field errors, API failures/retry and empty results. Run the two suites separately because the render suite intentionally replaces API_URL inside its disposable test process.

The first plain `node --test` attempt was blocked by sandbox subprocess permissions. The no-isolation command above passed. The first sandboxed production build failed fetching the existing Google Fonts; a network-enabled rerun passed. No font, dependency or shared configuration change was made. Installed Next.js documentation confirms `.next/dev` and production `.next` outputs are separate.

Live backend verification used only public hotel GET requests. Seventeen cases passed: city/country searches; unknown/mismatched destinations; past/same-day dates; fractional guests/zero rooms; inverted prices/invalid rating; an inclusive exact-price filter; unrated exclusion; price ascending/descending and rating sorting requests; page two; and no results. Successful responses used page size ten and EGP. Only one matching hotel existed for the selected dates, so those requests do not prove ordering across multiple live hotels or a populated live second page.

Six live frontend HTTP/SSR checks passed for initial, results, invalid range, repeated parameter, empty and out-of-range-page states. Rendered HTML contained the actual nightly/stay quotes and the exact booking link. The production build reports `/hotels` as dynamic.

Native VS Code browser verification displayed the live result and checked layouts at widths 375, 768 and 1280. Form controls, wrapping result content, prices and booking links were inspected. Submitting a filtered page-two search preserved price/sort criteria and removed the page parameter. The normal browser host was unavailable; the existing integrated preview was used instead and device emulation was closed afterwards. This is not an exhaustive cross-browser or accessibility audit.

### Existing hotel fixture, read on 28 November 2026

- Hotel `6afb4de84cb5e5d73beb3ff4`: active, Cairo/EG, EGP, three-star classification, no photos, WiFi, unrated with zero reviews.
- Policies: check-in 14:00, check-out 12:00; cancellation tiers 7 days = 100%, 3 days = 50%.
- For 15–17 January 2027 and two guests/one room, search returned this hotel at EGP 1,500/night and EGP 3,000 for the cheapest qualifying room's two-night stay.
- The public availability response returned T102 (capacity two) at those amounts. T101 was absent for those dates. This verifies its absence from availability, not the private booking's current status/payment details.
- The confirmed booking, flight fixtures and airline policies were not modified. No accounts, bookings, holds, payments or database fixtures were created.

## Remaining manual checks

1. Open `/hotels`; verify the initial state and required fields.
2. Search Cairo, 15–17 January 2027, two guests and one room. Recheck current live amounts; availability may change.
3. Expand filters. Try minimum/maximum 1500, then a minimum guest rating of 1. The currently unrated fixture should be excluded by the rating filter.
4. Test invalid dates, room/guest counts and mismatched city/country through both the form and direct URLs.
5. Open a filtered URL with `page=2`, then submit the form. Confirm criteria remain and pagination resets.
6. Check browser Back/Forward, Clear search, loading feedback, keyboard navigation and your preferred browsers at mobile/tablet/desktop widths.
7. If desired, manually authenticate and follow Choose rooms. Inspect only; do not submit a reservation/hold/payment or act on the protected confirmed booking.
8. Repeat populated pagination and multi-hotel sorting against suitable existing data when available. Do not create shared fixtures merely for this check.

Before committing, Yassin must review the implementation and rerun affected checks. No commit, push or PR is authorized by the implementation request.
