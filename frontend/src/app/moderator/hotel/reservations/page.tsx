import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Card, EmptyState, ErrorState, Pagination } from "@/components/ui";
import { serverFetch } from "@/lib/api/server";
import type { Paginated } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatDate, formatMoney } from "@/lib/format";
import { bookingStatusTone, type HotelBookingStatus } from "@/lib/hotel-bookings";
import { type HotelReservation, guestName } from "@/lib/hotel-moderator";
import { DashboardShell, one } from "../dashboard";

export const metadata: Metadata = { title: "Hotel reservations", robots: { index: false } };

const PATH = "/moderator/hotel/reservations";
const STATUSES: HotelBookingStatus[] = ["Pending Payment", "Confirmed", "Completed", "Expired", "Cancelled"];

/** HTL-22 (Mohamed Hashad): this hotel's reservations with guest, dates and status, 10 per page. */
export default async function HotelReservationsPage({ searchParams }: PageProps<"/moderator/hotel/reservations">) {
  const sp = await searchParams;
  const page = Math.max(1, Number(one(sp.page)) || 1);
  const status = STATUSES.find((s) => s === one(sp.status));
  return <DashboardShell tab="reservations">{(hotel) => <Reservations hotelId={hotel._id} page={page} status={status} />}</DashboardShell>;
}

async function Reservations({ hotelId, page, status }: { hotelId: string; page: number; status?: HotelBookingStatus }) {
  let data: Paginated<HotelReservation>;
  try {
    data = await serverFetch<Paginated<HotelReservation>>(`/hotels/${hotelId}/reservations`, { query: { page, status } });
  } catch {
    return <ErrorState message="We couldn't load the reservations. Please refresh the page." />;
  }
  const filter = (s?: string) =>
    cn(
      "rounded-full px-3 py-1 text-xs font-medium ring-1 ring-inset",
      status === s ? "bg-brand-50 text-brand-700 ring-brand-200" : "text-ink-700 ring-line",
    );
  return (
    <>
      <nav aria-label="Filter by status" className="mb-4 flex flex-wrap gap-2">
        {[undefined, ...STATUSES].map((s) => (
          <Link
            key={s ?? "all"}
            href={s ? `${PATH}?${new URLSearchParams({ status: s })}` : PATH}
            className={filter(s)}
            aria-current={status === s ? "page" : undefined}
          >
            {s ?? "All"}
          </Link>
        ))}
      </nav>
      {data.items.length === 0 ? (
        <EmptyState title="No reservations" description="Reservations for your hotel will appear here." />
      ) : (
        <>
          <ul className="stagger space-y-3">
            {data.items.map((r) => (
              <li key={r._id}>
                <Card className="p-4">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <p className="text-base font-semibold text-ink-900">{guestName(r)}</p>
                      <p className="text-sm text-ink-700">
                        {formatDate(r.checkInDate)} – {formatDate(r.checkOutDate)} · Room{r.rooms.length === 1 ? "" : "s"}{" "}
                        {r.rooms.map((room) => room.roomNumber).join(", ")}
                      </p>
                      <p className="mt-1 text-xs text-ink-500">{r.reference ? `Reference ${r.reference}` : "No reference yet"}</p>
                    </div>
                    <div className="flex items-center gap-3 sm:flex-col sm:items-end">
                      <Badge tone={bookingStatusTone[r.status]}>{r.status}</Badge>
                      <span className="text-sm font-semibold text-ink-900">{formatMoney(r.totalAmount, r.currency)}</span>
                    </div>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
          <Pagination meta={data.meta} basePath={PATH} query={{ status }} />
        </>
      )}
    </>
  );
}
