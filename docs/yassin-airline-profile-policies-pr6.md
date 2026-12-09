# PR 6: airline moderator profile and policies

Implemented for Yassin Shawr on 5 December 2026. Frontend only.

## Repository verification and dependency

- Branch: `feature/airline-profile-policies-ui`.
- Initial HEAD: `ac4632a97f5fc85ed683627796721f55963e20bc`.
- Local parent `feature/airline-moderator-backend`: the same commit.
- Initial working tree clean; initial diff against the parent empty.
- PR 5 is PR #66 and is an intentional unmerged dependency. The dependent PR
  must target **`feature/airline-moderator-backend`**, not `develop`, while PR 5
  remains unmerged. Recheck the base after PR 5 merges; do not include its backend
  work as new PR 6 changes. No remote branch status was queried in this task.
- Both protected reads exist in the inherited controllers: `GET /api/airlines/mine`
  and `GET /api/flights/mine`. This is source/contract verification, not a new live
  authenticated endpoint test. PR 6 uses only the airline read.

Read root rules, frontend rules/README, PR 5 integration notes, installed Next
16.4.6 server/client, error-handling and router guides, Milestone 1 split pages
3-4, Milestone 2 split v3 pages 1-2, and the supplied project description's relevant
frontend/rendering/AI-log sections. Document workflow instructions were reference
material; Yassin's pasted request controlled the narrower PR 6 scope and dependent
base. No comprehensive repository/backend audit was repeated.

## Requirements and coverage

Authoritative source: `docs/requirements/Final_ SP1_Reviewed_Requirements.xlsx`,
**Mandatory** sheet. The five descriptions below are exact description-cell text.

| ID / row | Official wording | PR 6 coverage |
| --- | --- | --- |
| FLT-01 / 17 | The system shall allow an admin to create an airline profile and an airline moderator to edit their airline's profile (name, code, logo). | Assigned moderator edits name/code/logo; admin creation remains existing teammate work. |
| FLT-08 / 23 | The system shall allow an airline moderator to define a price per extra bag (>0) and a maximum number of extra bags per passenger (>=0). Each extra bag has the same maximum weight as the cabin's free baggage allowance. | Separate extra-baggage form, positive price, integer maximum including zero; cabin-weight explanation. |
| FLT-09 / 24 | The system shall allow an airline moderator to define cancellation tiers, each with a unique days-before-departure threshold (integer >=0) and a refund percentage (0-100%). The refund for a cancellation uses the tier with the highest threshold not exceeding the days remaining; if no tier applies, the refund is 0%. | Add/edit/remove draft tiers, correct read/write mapping, validation and calculation explanation. Actual cancellation/refund processing is unchanged. |
| ACC-15 / 14 | The system shall allow an admin to suspend and reactivate a moderator account (a suspended moderator cannot log in) and, separately, to deactivate and reactivate a hotel or airline. A deactivated provider's listings are hidden from search and cannot be booked; existing Confirmed bookings remain valid. Affected parties receive an in-app notification. | Displays provider status and deactivation implications; preserves existing account restrictions and allows supported management edits. No admin/status/notification implementation is claimed. |
| PAY-04 / 98 | All flight and hotel prices, payments and refunds shall use a single platform currency. | Labels baggage price in EGP, using the existing platform contract. The workbook does not itself name EGP. No price conversion or refund calculation. |

GEN-02 (row 86): inline field errors. GEN-08 (92): JPG/PNG, 5 MB, one logo.
GEN-13 (100): backend remains authoritative for validation/ownership. GEN-14..17
(102-105): grouped sections, shared components/tokens, keyboard labels, independent
drafts, loading/success/error/retry feedback and responsive layouts. Tier removal
edits a local draft; only explicit Save replaces the policy. No delete/cancel
operation on a persisted record is introduced (GEN-03).

## Routes and rendering

- Implemented management page: **`/moderator/airline`**. Profile/logo, baggage and
  cancellation sections use `#airline-profile`, `#baggage-policy`, and
  `#cancellation-policy` anchors on that page.
- Existing role-specific header navigation is reused unchanged. Its Flights link
  targets `/moderator/airline/flights`; that index is still absent and belongs to
  PR 7. PR 6 does not add a flight page or a second link to that unfinished index.
- Existing `/moderator/airline/flights/[id]/bookings` remains Omar Hashem's page,
  linked by `routes.airlineFlightBookings(id)` when PR 7 supplies a flight list.
- Dynamic SSR via authenticated, uncached `serverFetch('/airlines/mine')` supplies
  initial values. The production build reports this route as dynamic. Forms and
  upload controls are Client Components using shared `apiFetch`.
- Added route loading and safe error/retry boundaries. An API read error shows the
  backend-safe shared error message with a same-route retry link.

## Authentication and ownership

The existing airline layout uses `requireRole(AIRLINE_MODERATOR)`. The page also
calls it before its own read because layouts and pages can render concurrently;
the shared cached current-user lookup is reused. Guests/expired sessions keep the
existing session-renewal/login return path; wrong roles go to `/forbidden`; pending
password changes go to `/change-password`. `serverFetch` redirect exceptions are
not swallowed. `apiFetch` retains its existing mutation-time expiry/password
navigation. No global authentication code changed.

Suspended/deactivated accounts fail closed through the existing guards/layout;
the existing outer shared boundary can show generic recovery feedback for an
account-level error before the page renders. Provider deactivation is separate:
active moderators can still read and edit profiles/policies under the current
service methods, which do not call `assertActive()`. Only baggage writes also
require stored EGP currency. Legacy differing currency is displayed explicitly,
with baggage editing disabled and administrator-review guidance; other supported
edits stay available. Status/currency are never editable or submitted.

The server resolves the assignment. No route/query/form airline ID selects the
read. Every mutation uses the `_id` returned by `/mine`. Backend ownership guards
remain authoritative on every write. Post-save reads verify that the assignment
ID still matches; changed assignments require reloading before further edits in
that form. Nothing stores or parses authentication tokens.

## Profile and logo contracts

Read: `GET /api/airlines/mine` returns `_id`, `name`, `code`, `logoUrl`, `currency`,
`status`, and `policy: null | { airlineId, extraBagPrice: number | null,
maxExtraBags, cancellationTiers: [{ daysBefore, refundPercentage }] }`.

Write: `PATCH /api/airlines/{assignedId}` accepts only changed `name`, `code`,
and/or `logoAssetId`. No redundant unchanged fields, raw `logoUrl`, currency,
status, policy or client-selected provider ID enter the body. Name/code are
trimmed; code is uppercase, matching the schema. Name is required and limited to
100 characters; code is required. The actual DTO/schema has **no code regex,
IATA-length constraint or code length maximum**; none is invented. Backend 409
conflicts/general errors and field details are shown without losing drafts.

Logo: `POST /api/uploads` with **one multipart `file` field only**, no type/owner
fields. It returns `{ id, url, mimeType, size }`; only `id` becomes `logoAssetId`.
The UI checks JPG/PNG MIME, nonempty content and at most `5 * 1024 * 1024` bytes;
the existing backend independently checks actual file bytes/size and ownership.
The resolver requires the current uploader's asset and supports one logo per
airline. Existing/missing/broken images have previews/fallbacks, including an image
that fails before hydration. Pending upload prevents profile submission.

The shared `ImageUpload` contract/type and API conventions are reused, but a
small airline-specific control is necessary: the shared uploader exposes neither
pending state to coordinate Save nor this profile's broken-image/retry handling.
No shared uploader or backend asset logic changed.

An uploaded replacement stays staged until Save profile. A failed profile save
retains the same asset for retry; no automatic re-upload. A staged upload disables
additional selection until save, avoiding repeated orphan creation. There is no
logo-removal feature or invented cleanup endpoint. The backend permits up to 20
unattached uploads per user and has no exposed deletion/cleanup operation here.
Abandoning an uploaded draft may leave an unused upload.

**Existing consistency limitation:** upload, asset attachment and profile write
are not one transaction. If profile saving fails after resolver attachment, asset
bookkeeping may already have changed. The UI reports that the save was not
confirmed and the image may already be attached, retaining the ID for the
resolver's supported same-airline retry. It does not promise rollback or atomicity.
A lost network response can also leave a write's outcome unknown.

## Baggage policy

`PUT /api/airlines/{assignedId}/baggage-policy` writes exactly
`{ extraBagPrice: number, maxExtraBags: number }`. Price is required, positive and
finite. Maximum is required, nonnegative and a safely representable integer;
zero is preserved throughout initialization, validation, submission and refresh.
No artificial two-decimal rounding is applied.

Null policy or null stored price is unconfigured. A completely missing policy
starts blank rather than silently creating defaults. The form explains that extra
bags use the applicable cabin maximum weight; free bags and weight are PR 7 cabin
fields. Only an explicit save writes/upserts a policy.

## Cancellation policy

Read `policy.cancellationTiers`; write exactly
`PUT /api/airlines/{assignedId}/cancellation-policy` with
`{ tiers: [{ daysBefore, refundPercentage }] }`. Day thresholds must be required,
unique, nonnegative, safely representable integers. Refunds must be required,
finite numbers in inclusive range 0-100; fractional percentages are supported.
No monotonic refund rule or maximum tier count exists in the actual DTO/schema.

The editor initializes and refreshes saved rows in descending threshold order.
New rows start blank. Draft submission keeps its indices so backend field errors
still refer to the correct editable row; the existing backend sorts saved tiers
descending, and the subsequent read displays that authoritative order.

The existing DTO accepts **`tiers: []`**. All rows can be removed from the local
draft and explicitly saved as an empty policy, with a visible all-cancellations
0% explanation. Missing policy is labelled separately from a configured empty
policy or zero-refund rows. First baggage save updates policy-existence feedback
without discarding cancellation drafts. Highest applicable threshold/no applicable
tier semantics are explained on the page. No refund-processing code changed.

## Independent form state and recovery

Each form has independent validation, errors, pending state, synchronous duplicate
submission guard and success feedback. Disabled fieldsets protect in-flight
drafts. Saving performs its write followed by an uncached `GET /airlines/mine`;
only that form replaces its draft with the authoritative values. Other forms keep
their unsaved input and row edits; components are not remounted on section saves.
Overview currency/status/policy-existence can update from the read independently.

If the write succeeds but refresh fails, feedback explicitly says so, locks that
form and offers **Reload saved values**. This retries only GET, never repeats the
mutation or upload. Ordinary write failures keep the editable draft for retry.

## Executed verification

Run from `frontend/`:

| Command/check | Actual result |
| --- | --- |
| `npm.cmd run typecheck` | Pass. |
| `npm.cmd run lint` | Pass. |
| `npm.cmd run build` | Pass, dynamic airline page. First sandbox run compiled but could not spawn the TypeScript worker (`EPERM`); rerun with process permission passed. |
| `node --test --test-isolation=none tests/airline-moderator.test.mjs tests/hotel-search.test.mjs tests/hotel-search-render.test.mjs` | 48/48 counted tests passed: 33 new validation cases, 8 existing search units and 6 existing SSR cases plus their enclosing test. |
| Browser command below | 25/25 counted tests passed: 24 focused SSR/browser cases plus the enclosing test. |
| Responsive screenshots | Visually inspected 375, 768 and 1280px screenshots; no horizontal overflow, clipped controls or overlapping sections. |
| Git whitespace/scope checks | Passed; exact final file/line statistics are in the final handoff. |

Browser test command used an already-installed bundled Playwright and system
Chrome, without installing any package or modifying dependencies:

```powershell
$env:PLAYWRIGHT_MODULE='C:/Users/Yassin/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'
$env:PLAYWRIGHT_EXECUTABLE_PATH='C:/Program Files/Google/Chrome/Application/chrome.exe'
node --test --test-isolation=none tests/airline-moderator-ui.test.mjs
```

On another machine, use its existing Playwright module/browser paths, or omit the
variables when Playwright and its browser already resolve normally. Build first.
The first browser launch was blocked by sandbox `EPERM`; the permitted rerun
passed. Earlier test iterations corrected readiness/accessibility selectors and
found the pre-hydration broken-logo edge case, which is fixed. Expected logged
403s in restricted-account fixtures and Node's existing module-type warning are
not failing tests. Screenshot artifacts are ignored under `.next/airline-pr6/`.

Tests use real production Next routing, the existing auth helpers, React forms
and shared API helpers with **in-memory local HTTP stubs**. Server `API_URL` is
explicitly isolated. The test HTTP server intercepts every browser `/api/*` call
before the build-time proxy rewrite; external browser origins are blocked. Only
synthetic session markers are created in a temporary Chrome profile; no real
credential, session or environment-secret file is inspected. No backend process,
database, lifecycle worker, seed or live upload is used.

Coverage includes initial SSR/loading, role/guest/expired/forced-password/account
restrictions, assignment/missing-airline errors and retry, unconfigured/partial/
empty policies, deactivated/legacy-currency providers, minimal assigned-ID profile
writes, validation/conflicts, authoritative refresh and read-only retry, duplicate
submission, existing/missing/broken/uploaded logos, invalid/oversized images,
upload/save failures with retained asset, zero baggage maximum, cancellation
mapping/add/remove/unique thresholds/ranges/empty writes, independent unsaved
drafts, keyboard focus and all three viewport widths.

No PR 6 authenticated **live read-only** or **live mutation** test was performed.
PR 5's earlier user-reported live results are not presented as new PR 6 evidence.
Backend guards/ownership/upload internals are inherited contracts; these frontend
stubs do not independently establish actual MongoDB persistence or upload-byte
validation. No unrelated backend audit/tests were run.

## Exact manual acceptance checklist

Read-only checks below can use the existing normal frontend/backend and accounts.
Authenticate yourself in the browser; do not share credentials/cookies/tokens.
Do not alter shared accounts/assignments/provider data merely to create a case.
Unavailable account/data conditions remain unverified manually.

1. Open `http://localhost:3001/moderator/airline` as a guest. Expect session
   renewal/login with `returnTo=/moderator/airline`. Log in normally as the
   assigned airline moderator; complete any required password change.
2. Compare name, code, current logo, currency/status, baggage values and saved
   descending cancellation tiers with read-only `GET /api/airlines/mine` in your
   own browser/Swagger session. No write should occur during rendering.
3. Append `?airlineId=<another-id>` to the page URL; it must still show the same
   assigned airline. With existing other-role accounts, expect `/forbidden` and
   no management form. Existing restricted accounts must not expose the form.
4. If existing data supplies a deactivated provider, verify its warning and
   readable fields; no status/reactivation action exists. If no policy exists,
   verify unconfigured messages/blank baggage/no invented tiers. If a policy
   exists with null price/zero maximum/empty tiers, verify the distinct display.
5. Without saving, try blank name/code, negative price, fractional maximum,
   duplicate/fractional/negative day thresholds and percentages outside 0-100.
   Expect inline errors and no mutation for invalid submissions. Remove added
   draft rows or reload when finished. Try keyboard Tab/Shift+Tab and 375/768/1280
   browser widths; labels/actions must remain usable without horizontal scroll.
6. Temporarily block `GET /api/airlines/mine` using browser request blocking and
   reload; expect error/retry. Unblock and retry. Do not edit the running backend
   or database to simulate this.

For mutation acceptance **use the isolated automated suite above**, or an
explicitly authorized disposable/local stub environment. Do not run the following
against shared provider data merely to demonstrate functionality:

7. In isolation change name/code. Save; inspect exactly one assigned-ID PATCH,
   changed fields only, then a GET `/mine`. Confirm normalized authoritative
   values/success and no duplicate request on rapid repeated submit. Stub a 409
   conflict and check inline/general feedback with draft retained.
8. Upload a synthetic valid JPG/PNG: POST one multipart `file`, wait for pending
   completion, then Save profile. Verify `logoAssetId` is the returned ID and no
   raw URL/unsupported field is sent. Invalid/oversized files must not upload.
   Stub upload failure and then profile failure; the latter retains the asset
   for retry with no second upload. Verify missing/broken current-logo fallback.
9. Save price `300.125`, maximum `0`; expect exactly the two baggage fields in
   PUT, successful GET and preserved zero. Leave profile/cancellation edits
   unsaved while doing this; both drafts must survive.
10. Edit/add/remove tiers; save valid 0% and 100% refunds. Inspect `{ tiers: [...] }`,
    not `{ cancellationTiers: [...] }`, and descending authoritative readback.
    Explicitly save an empty array in isolation and verify configured-empty
    feedback, distinct from absent policy.
11. Stub success on a write followed by failed `/mine`. Expect the explicit
    saved-but-refresh-failed message. Restore reads and click Reload saved values;
    there must be only GET, with no repeated PUT/PATCH/POST.
12. Stub session expiry/forced-password errors on read and mutation. Expect the
    existing login-return/password-change flow; no additional unauthorized save.

## Remaining limitations and PR 7 handoff

- PR 5 must supply the read contract before this dependent frontend can work on
  an integrated base. No new backend endpoint was introduced.
- No current live authenticated verification/persistence evidence; isolated
  browser tests exercise contracts, not a shared provider or database.
- Existing upload/profile consistency gap, unattached-upload cap and lack of
  logo-removal/cleanup remain as described above. Network write outcomes may be
  uncertain; no atomicity guarantee is made.
- Existing shared account-level errors can use generic recovery feedback.
- Flight/cabin UI, home/search work, refunds, provider status changes, shared auth
  and unrelated teammate code are outside this PR. The pre-existing Flights
  navigation target remains unfinished until PR 7.
- PR 7 should use `GET /flights/mine?page=...&status=...`, its `meta` pagination
  (size 10), effective statuses, UTC/local-zone pairs and backend cabin values.
  Use the server-resolved airline ID for existing create endpoints and existing
  own-flight mutation contracts. Free baggage count/weight belong to cabins,
  unlike this page's extra-bag policy. Reuse `routes.airlineFlightBookings(id)`;
  leave Omar's booking/passenger implementation intact. See PR 5 notes for the
  full existing create/edit/cancel/cabin contract.
- No staging, commit, push, PR creation, branch switch, merge, reset, rebase or
  cherry-pick was performed. Work remains local and unstaged for review.

## Manual acceptance results - 5 December 2026

Manual browser testing completed with a dedicated airline moderator
assigned to Yassin Demo Air (YS).

| Check | Result |
|---|---|
| Moderator dashboard | PASS |
| Airline profile information | PASS |
| Logo fallback and replacement controls | PASS |
| Profile validation | PASS |
| Baggage policy empty state | PASS |
| Baggage price validation | PASS |
| Maximum extra bags validation | PASS |
| Cancellation policy empty state | PASS |
| Add/remove cancellation tiers | PASS |
| Duplicate cancellation thresholds | PASS |
| Refund percentage validation | PASS |
| Independent form drafts | PASS |
| Provider ownership protection | PASS |
| Guest authentication protection | PASS |
| Unauthorized role protection | PASS |
| Responsive design (375/768/1280 px) | PASS |

Total: 16/16 manual acceptance checks passed.

Results are based on manual tester confirmation and browser screenshots.
Live airline policy mutations and logo uploads were not performed.
Populated policy states and successful writes were covered by isolated
automated tests.

An existing forced-password-change page reload issue was encountered
during moderator authentication. The required password change was
completed through the supported Swagger endpoint. The suspected shared
authentication/notification redirect issue remains outside PR 6 scope.
