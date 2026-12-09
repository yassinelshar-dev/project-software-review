import type { Metadata } from "next";
import Link from "next/link";
import { Badge, ButtonLink, Card, Container, EmptyState, ErrorState, PageHeader, Pagination } from "@/components/ui";
import { serverFetch } from "@/lib/api/server";
import type { Paginated } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatDate, formatMoney } from "@/lib/format";
import { type HotelBooking, bookingStatusTone, hotelName } from "@/lib/hotel-bookings";
import { routes } from "@/lib/routes";

export const metadata: Metadata = { title: "My hotel reservations", robots: { index: false } };

const GROUPS = [
  { value: "upcoming", label: "Upcoming" },
  { value: "past", label: "Past" },
  { value: "cancelled", label: "Cancelled" },
  { value: null, label: "All" },
] as const;

/**
 * HTL-20 (Mohamed Hashad): my hotel reservations grouped as Upcoming, Past and Cancelled, 10 per page.
 * Dynamic SSR: the user's own data, read with their cookies on every request.
 */
export default async function MyHotelBookingsPage({ searchParams }: PageProps<"/bookings/hotels">) {
  const sp = await searchParams;
  const raw = Array.isArray(sp.group) ? sp.group[0] : sp.group;
  // No ?group= means Upcoming; ?group=all (or anything unknown) means All.
  const group: string | null = raw === undefined ? "upcoming" : GROUPS.some((g) => g.value === raw) ? raw : null;
  const pageRaw = Array.isArray(sp.page) ? sp.page[0] : sp.page;
  const page = Math.max(1, Number(pageRaw) || 1);

  let data: Paginated<HotelBooking>;
  try {
    data = await serverFetch<Paginated<HotelBooking>>("/hotel-bookings", { query: { page, group: group ?? undefined } });
  } catch {
    return (
      <Container>
        <PageHeader title="My hotel reservations" />
        <ErrorState message="We couldn't load your reservations. Please refresh the page." />
      </Container>
    );
  }

  const tab = (active: boolean) =>
    cn("rounded-lg px-3 py-1.5 text-sm font-medium", active ? "bg-brand-600 text-white" : "text-ink-700 hover:bg-page");

  return (
    <Container size="md">
      <PageHeader
        title="My hotel reservations"
        actions={
          <ButtonLink href={routes.hotels} variant="secondary" size="sm">
            Find a hotel
          </ButtonLink>
        }
      />
      <nav aria-label="Reservation groups" className="mb-4 flex flex-wrap gap-2">
        {GROUPS.map((g) => (
          <Link
            key={g.label}
            href={`${routes.myHotelBookings}?group=${g.value ?? "all"}`}
            className={tab(group === g.value)}
            aria-current={group === g.value ? "page" : undefined}
          >
            {g.label}
          </Link>
        ))}
      </nav>

      {data.items.length === 0 ? (
        <EmptyState
          title={group === "cancelled" ? "No cancelled reservations" : group === "past" ? "No past stays yet" : "No reservations yet"}
          description="When you book a hotel, your reservations will appear here."
          action={
            <ButtonLink href={routes.hotels} size="sm">
              Find a hotel
            </ButtonLink>
          }
        />
      ) : (
        <>
          <ul className="stagger space-y-3">
            {data.items.map((b) => (
              <li key={b._id}>
                <Link href={routes.myHotelBooking(b._id)} className="block rounded-xl focus-visible:outline-2 focus-visible:outline-brand-600">
                  <Card className="p-4 hover:border-brand-200">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <h2 className="text-base font-semibold text-ink-900">{hotelName(b)}</h2>
                        <p className="text-sm text-ink-700">
                          {formatDate(b.checkInDate)} – {formatDate(b.checkOutDate)} · {b.rooms.length} room{b.rooms.length === 1 ? "" : "s"}
                        </p>
                        <p className="mt-1 text-xs text-ink-500">{b.reference ? `Reference ${b.reference}` : "No reference yet"}</p>
                      </div>
                      <div className="flex items-center gap-3 sm:flex-col sm:items-end">
                        <Badge tone={bookingStatusTone[b.status]}>{b.status}</Badge>
                        <span className="text-sm font-semibold text-ink-900">{formatMoney(b.totalAmount, b.currency)}</span>
                      </div>
                    </div>
                  </Card>
                </Link>
              </li>
            ))}
          </ul>
          <Pagination meta={data.meta} basePath={routes.myHotelBookings} query={{ group: group ?? "all" }} />
        </>
      )}
    </Container>
  );
}
