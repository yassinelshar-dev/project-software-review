import type { Metadata } from "next";
import Link from "next/link";
import { Badge, ButtonLink, Container, EmptyState, ErrorState, PageHeader, Pagination } from "@/components/ui";
import { StatusBadge } from "@/components/flights/status-badge";
import { Tabs } from "@/components/flights/tabs";
import { serverFetch } from "@/lib/api/server";
import { ApiError, errorMessage } from "@/lib/api/error";
import type { Paginated } from "@/lib/api/types";
import { formatMoney } from "@/lib/format";
import { localTime } from "@/lib/flights/format";
import { flightLinks } from "@/lib/flights/links";
import type { BookingGroup, FlightBookingItem } from "@/lib/flights/types";

// Rendering: dynamic SSR. The list is private to the logged-in user, so it is rendered per request
// with serverFetch (cookies). Tabs and pagination are plain links: no client JavaScript needed.
export const metadata: Metadata = { title: "My flight bookings", robots: { index: false } };

const GROUPS: { key: BookingGroup; label: string }[] = [
  { key: "upcoming", label: "Upcoming" },
  { key: "past", label: "Past" },
  { key: "cancelled", label: "Cancelled" },
];
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function MyFlightBookingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const group = (GROUPS.find((g) => g.key === first(sp.group))?.key ?? "upcoming") as BookingGroup;
  const page = Math.max(1, Number(first(sp.page)) || 1);

  let data: Paginated<FlightBookingItem> | null = null;
  let error: string | null = null;
  try {
    data = await serverFetch<Paginated<FlightBookingItem>>("/flight-bookings", { query: { group, page } });
  } catch (e) {
    if (!(e instanceof ApiError)) throw e; // let Next.js redirects pass through
    error = errorMessage(e);
  }

  return (
    <Container size="md" className="py-8">
      <PageHeader
        title="My flight bookings"
        actions={
          <ButtonLink href={flightLinks.search} variant="secondary">
            Search flights
          </ButtonLink>
        }
      />
      <Tabs items={GROUPS.map((g) => ({ label: g.label, href: flightLinks.myBookings(g.key), active: g.key === group }))} />

      {error && (
        <div className="mt-6">
          <ErrorState
            title="Could not load your bookings"
            message={error}
            action={
              <ButtonLink href={flightLinks.myBookings(group)} variant="secondary">
                Try again
              </ButtonLink>
            }
          />
        </div>
      )}

      {data && data.items.length === 0 && (
        <div className="mt-6">
          <EmptyState
            icon="✈️"
            title={`No ${group} flight bookings`}
            description="When you book a flight it will show up here."
            action={<ButtonLink href={flightLinks.search}>Search flights</ButtonLink>}
          />
        </div>
      )}

      {data && data.items.length > 0 && (
        <>
          <ul className="stagger mt-6 space-y-3">
            {data.items.map((b) => (
              <li key={b._id}>
                <Link
                  href={flightLinks.booking(b._id)}
                  className="block rounded-[var(--radius-card)] border border-line bg-surface p-4 hover:border-brand-200"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-ink-900">
                        {b.departureAirport} → {b.arrivalAirport}{" "}
                        <span className="font-normal text-ink-500">· Flight {b.flightNumber}</span>
                      </p>
                      <p className="text-sm text-ink-700">{localTime(b.departureTime, b.departureTimeZone)}</p>
                      {b.returnSegment && (
                        <p className="text-sm text-ink-700">
                          <span className="text-ink-500">Return: </span>
                          {b.returnSegment.departureAirport} → {b.returnSegment.arrivalAirport} ·{" "}
                          {localTime(b.returnSegment.departureTime, b.returnSegment.departureTimeZone)}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {b.returnSegment && <Badge tone="info">Round trip</Badge>}
                      <StatusBadge status={b.status} />
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm text-ink-500">
                    <span>Ref: {b.reference ?? "awaiting payment"}</span>
                    <span>{b.cabinClass}</span>
                    <span>
                      {b.passengers.length} passenger(s): {b.passengers.map((p) => p.fullName).join(", ")}
                    </span>
                    <span className="font-medium text-ink-700">{formatMoney(b.totalAmount, b.currency)}</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          <Pagination meta={data.meta} basePath="/bookings/flights" query={{ group }} />
        </>
      )}
    </Container>
  );
}
