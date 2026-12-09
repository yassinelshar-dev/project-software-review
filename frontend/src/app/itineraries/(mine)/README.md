# Nour Nayer: Milestone 2 itineraries

This area implements the private itinerary list, creation form, and editor for ITN-01–ITN-18 and ITN-25–ITN-28. The editor also exposes the visibility switch required by the work split (ITN-20). Public search, public detail, and cloning remain Roba's responsibility.

## Rendering and ownership

The list and detail pages are Server Components. They use authenticated `serverFetch` without shared caching because their contents belong to the current user. The existing layout requires `UserRole.USER`, and the existing `LOGIN_REQUIRED` rule covers these routes. Forms, confirmations, local pagination, image attachment, downloads, and searches are Client Components because they handle user interaction. Successful mutations refresh the server-rendered data.

All API calls use the existing client or server helper. The backend supplies dates, city groups, totals, conversion results, booking status, and availability. The frontend only formats those values. Reference selections are a snapshot of the official `docs/requirements/Countries.csv`, `Cities.csv`, and `Airports.csv`; regenerate `reference-data.json` if those files change. There are no country/city read endpoints in the current backend.

## Shared card for Roba

```tsx
import { ItineraryCard } from "@/components/shared/itinerary-card";

<ItineraryCard itinerary={itinerary} />
```

The object requires `id`, `title`, `countries`, and `dayCount`. `startDate` and `visibility` are optional. The default link uses `routes.publicItinerary(id)`, so it works on public search and author pages without accessing a session. The private list passes `audience="owner"` to use `routes.itinerary(id)`.

## Verification on 25 November 2026

- `npm run typecheck`, `npm run lint`, and `npm run build` passed. The build required network access for the foundation's existing Google Fonts.
- Isolated Edge browser checks covered login and role protection; empty, loading, and error feedback; inline validation; itinerary creation and editing; days and reordering; activities including clearing optional values; image upload, attachment, and removal; budget and transport mutations; booking links; destructive confirmation and cancellation; hotel and round-trip flight searches; airport-local time display; PDF download and failure; and API field errors.
- Boundary checks covered the 60-day limit, ten-row list/day/activity pagination, currency selection, and 375px horizontal overflow. Mobile and desktop screenshots were inspected.
- Browser checks used an in-memory API fixture on port 3100. They did not contact the shared database or prove live NestJS integration, actual currency conversion, booking eligibility, real upload persistence, or PDF contents.

## Live setup follow-up

The feature branch now includes `develop` through PR #50. Frontend typecheck, lint, and build passed again after the merge. PR #51 was still open when checked and is not included. Draft PR #53 targets `develop`.

With the user's explicit follow-up authorization, local ignored environment files were configured. NestJS connected successfully to the team's Atlas database, Swagger became available at `http://localhost:3000/api/docs`, and its itinerary schemas and routes were checked against this implementation. The frontend runs at `http://localhost:3001`. No credentials were committed. Backend dependencies were installed with the unused mongodb-memory-server postinstall download disabled; this does not affect Atlas operation.

Live authenticated workflow checks remain pending: automatic approval review required the human to complete the registration form's terms/privacy acceptance. After registration and login through the frontend, repeat the workflows using only clearly identified Nour test data. Check genuine exchange-rate failure/cached-rate responses, eligible and ineligible booking links, ownership errors, upload limits and persistence, both flight legs, and downloaded PDF contents. Delete only test data created for these checks. Stripe keys are not configured, so payment endpoints remain disabled; do not create real reservations merely to bypass that limitation.

## Live verification on 26 November 2026

Using the human-created Nour Test account, verified itinerary creation, required-field errors, adding Cairo and Dubai days, activity saving (100 EGP), daily food budget (50 EGP), transport saving (25 EGP), and server-calculated total (175 EGP). Currency navigation returned USD 3.20 with the server's 25 November rate date. Hotel suggestions returned an available Cairo hotel with correct booking links. Flight search returned the expected empty state for the selected dates. An unknown booking displayed "Booking not found". Cancelling the activity deletion dialog preserved the activity.

PDF download completed and its one-page text was inspected: title, date, Cairo day, activity, food budget, and 150 EGP total matched the state before transport was added. The title's em dash extracted as a replacement glyph; PDF font rendering needs separate backend review if visually reproduced.

Live upload persistence, successful eligible booking linking, destructive deletion, populated round-trip flight results, ownership denial, and genuine exchange-rate outage remain unverified. Fixture coverage above must not be treated as live evidence for these cases. The attempted live day reorder was inconclusive. Test data remains private for further checks.

Live follow-up: day reordering passed after waiting for the completed API refresh: Dubai became day 1 and Cairo became day 2. Live image upload could not be exercised because the browser automation file chooser timed out for both the visible upload control and the file input. This is a tooling limitation, not a confirmed application defect. Successful booking linking requires an eligible booking on this test account; populated flight results require matching inventory. These remain integration prerequisites, not passing tests.

After explicit action-time approval, deleted the Nour test transport entry through its confirmation dialog. Verified the entry disappeared, the transport empty state returned, and the server's USD total fell from 3.20 to 2.74 (remaining 150 EGP). Live deletion and budget recalculation passed.

Live populated flight verification: the only future Scheduled fixture in the shared database was YS9102 on 29 November 2026. With first city temporarily set to Cairo, the itinerary's one-way DXB-to-CAI search returned YS9102 as an outbound Economy option at 1,000 EGP. The UI showed 10:00 Dubai departure and 12:00 Cairo arrival, matching airport-local time. Restored first city to Dubai and verified it afterward. A round-trip search also returned YS9102 as its return leg; YS9101's 26 November 10:00 Cairo departure had already passed when tested, so that outbound fixture was filtered. No flight records were changed.
