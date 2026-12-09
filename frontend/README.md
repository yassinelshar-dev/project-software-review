# Frontend (Milestone 2): Next.js 16

The Next.js App Router frontend. **Read this before building your pages.** It is
the frontend part of `AI_RULES.md`: give both to your AI tool.

## Run it

```bash
# 1. backend (terminal 1)
cd backend && npm run start:dev          # http://localhost:3000

# 2. frontend (terminal 2)
cd frontend
cp .env.example .env.local               # API_URL, and NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY (pk_test_...) for payments
npm install
npm run dev                              # http://localhost:3001
```

Optional: put `FRONTEND_URL=http://localhost:3001` in `backend/.env`, so emailed
verification and reset links open the frontend's pages.

Before a PR: `npm run typecheck && npm run lint && npm run build` must pass.

## How it talks to the backend

The browser only ever calls **this app's own `/api/*`**. Next.js forwards it to
the backend (`next.config.ts` rewrite). So the login cookies belong to the
frontend's origin: no CORS, no tokens in JavaScript (ACC-19), and file
downloads work as plain links: `<a href={`/api/flight-bookings/${id}/e-ticket`}>`.

| Where | Use | Example |
|---|---|---|
| Client Component (`"use client"`) | `apiFetch` from `@/lib/api/client` | `await apiFetch<Paginated<Hotel>>("/hotels/search", { query: { city, page } })` |
| Server Component / server action | `serverFetch` from `@/lib/api/server` | `await serverFetch<User>("/users/me")` |
| Public SEO page (static / ISR) | `serverFetch(path, { auth: false, next: { revalidate: 60 } })` | blog post, public itinerary |

- Paths work with or without `/api`. Objects in `body` are sent as JSON.
- Every non-2xx throws **`ApiError`** (`status`, `code`, `message`, `fieldErrors`).
  Show `e.message`, and put `e.fieldErrors[name]` under the right input.
- Sessions are handled for you: an expired 15-minute access token is renewed
  automatically; an ended session (30 min idle) or a guest doing a restricted
  action goes to the login page and **comes back afterwards** (ACC-06, ACC-10).
- Never write your own fetch wrapper, never store tokens, never compute prices.

## Who is logged in, and protecting pages

| Need | Use |
|---|---|
| In a Server Component | `const user = await getCurrentUser()` (null for a guest), from `@/lib/auth/session` |
| Page needs login | `await requireUser()` at the top of your layout or page |
| Page needs a role | `await requireRole(UserRole.HOTEL_MODERATOR)` (others go to `/forbidden`) |
| In a Client Component | `const { user, status } = useAuth()` from `@/lib/auth/auth-context` |
| New area that needs login | also add its path to `LOGIN_REQUIRED` in `src/lib/routes.ts` |

Already protected by a layout: `/account`, `/admin` (admin), `/moderator/airline`,
`/moderator/hotel`, `/bookings` and `/favourites` (travellers), `/itineraries`
except `/itineraries/public` (travellers), `/notifications`.
Booking pages (`/flights/[id]/book`, `/hotels/[id]/book`) need
`await requireRole(UserRole.USER)` in their own `layout.tsx`.

The backend checks everything again; the frontend only decides what to show.

## Folders and agreed URLs

```
src/app/                 one folder per area (URL = folder)
  (auth)/                login, register, forgot/reset password, verify email (Mohamed Amr)
  account/               profile, password, deactivate (Mohamed Amr)
  flights/  hotels/      search, details (Yassin) · [id]/book (Omar Hashem / Hashad)
  bookings/flights|hotels  my bookings (Omar Hashem / Hashad)
  itineraries/(mine)/    my itineraries (Nour) · itineraries/public/ (Roba)
  blog/                  (Roba) · favourites/ (Youssef)
  moderator/airline|hotel  dashboards (Yassin / Hashad)
  admin/                 (Omar Rashed)
src/components/ui/       shared building blocks: import from "@/components/ui"
src/components/shared/   cross-team pieces (placeholders until their owner merges)
src/lib/                 api client, auth, routes, format helpers
```

Link to pages with the helpers in **`src/lib/routes.ts`** (`routes.bookFlight(id, { cabin, passengers })`,
`routes.bookHotel(id, { checkIn, checkOut, rooms })`, `routes.hotel(id)`, ...), not hand-written strings.
Each area currently has a "being built" placeholder page: replace it.

## Shared pieces (team contracts)

| Piece | Owner | Import |
|---|---|---|
| `apiFetch`, `serverFetch`, `ApiError` | Mohamed Amr | `@/lib/api/client`, `@/lib/api/server`, `@/lib/api/error` |
| `Button`, `ButtonLink`, `TextField`, `SelectField`, `TextAreaField`, `CheckboxField`, `Card`, `PageHeader`, `Container`, `Alert`, `Badge`, `Spinner`, `LoadingState` | Mohamed Amr | `@/components/ui` |
| `<Pagination meta onPage />` (client state), `<Pagination meta basePath query />` (links from a **server** page) or `<Pagination meta hrefFor />` (links from a **client** component only: a server page can't pass a function, it returns a 500) (GEN-05) | Mohamed Amr | `@/components/ui` |
| `<EmptyState title description action />` (GEN-04), `<ErrorState />` | Mohamed Amr | `@/components/ui` |
| `<ConfirmDialog open title onConfirm onCancel />`, `useConfirm()` (GEN-03) | Mohamed Amr | `@/components/ui` |
| `useToast()` → `toast.success(...)`, `toast.error(...)` (GEN-16) | Mohamed Amr | `@/components/ui` |
| `formatMoney`, `formatDate`, `formatDateTime(value, airportTimeZone)` (GEN-06) | Mohamed Amr | `@/lib/format` |
| `<PaymentStep bookingType bookingId onPaid onExpired />` | Youssef | `@/components/shared/payment-step` |
| `<ImageUpload type ownerId max onChange />` | Mohamed Hashad | `@/components/shared/image-upload` |
| `<NotificationBell />` | Mohamed Hashad | `@/components/shared/notification-bell` |
| `<FavouriteButton type targetId />` | Youssef | `@/components/shared/favourite-button` |
| `<ReportButton targetType targetId />` | Youssef | `@/components/shared/report-button` |
| `<RefundStatus refundId />` (PAY-03, on booking details) | Youssef | `@/components/shared/refund-status` |

The files in `components/shared/` are **placeholders with the agreed props**.
Owners: replace the body of your file, keep the name and props. Everyone else:
use them now; they start working when the owner merges.

## Rendering (be ready to justify it, project description §9)

| Strategy | When | How |
|---|---|---|
| Static / ISR | public content that is the same for everyone (blog post, public itinerary, home) | no cookies; `serverFetch(..., { auth: false, next: { revalidate: 60 } })` or `export const revalidate = 60` |
| Dynamic SSR | the user's own data (bookings, profile, dashboards), search results | `serverFetch` with cookies (default) |
| Client Component | forms, seat map, likes, Stripe, anything with clicks | `"use client"` + `apiFetch` |

Server Components by default; `"use client"` only for interactivity. Public
pages export `metadata` (or `generateMetadata`) for SEO.

## UI rules (graded: GEN-14..GEN-17)

- Build pages from `@/components/ui` and the colour tokens in `globals.css`
  (`bg-brand-600`, `text-ink-700`, `border-line`, ...). No other hex colours.
- Every page: `<Container>` + `<PageHeader>`; forms show inline field errors
  (GEN-02); ask before delete/cancel (GEN-03); empty lists show `<EmptyState>`
  (GEN-04); lists use `<Pagination>` (GEN-05); show loading, success and error
  feedback (GEN-16); check it at phone width (375px).
- Flight times in the airport's local time (GEN-06); money exactly as the backend sends it (EGP).
