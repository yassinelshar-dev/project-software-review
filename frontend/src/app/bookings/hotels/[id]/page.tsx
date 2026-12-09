import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RefundStatus } from "@/components/shared/refund-status";
import { Badge, Card, Container, PageHeader } from "@/components/ui";
import { ApiError } from "@/lib/api/error";
import { serverFetch } from "@/lib/api/server";
import { formatDate, formatMoney } from "@/lib/format";
import { type HotelBooking, type HotelReview, bookingStatusTone, canCancel, hotelIdOf, hotelName } from "@/lib/hotel-bookings";
import { routes } from "@/lib/routes";
import { CancelReservation, ContinuePayment, ReviewSection } from "./reservation-actions";

export const metadata: Metadata = { title: "Reservation details", robots: { index: false } };

/**
 * HTL-20 details (Mohamed Hashad), with cancel (HTL-21) and review (HTL-23).
 * Dynamic SSR: the user's own reservation, read with their cookies.
 */
export default async function ReservationPage({ params }: PageProps<"/bookings/hotels/[id]">) {
  const { id } = await params;
  let b: HotelBooking;
  try {
    b = await serverFetch<HotelBooking>(`/hotel-bookings/${id}`);
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.code === "INVALID_ID")) notFound();
    throw e;
  }
  const review = b.status === "Completed" ? await findMyReview(hotelIdOf(b), b._id) : null;

  return (
    <Container size="md">
      <p className="mb-2 text-sm">
        <Link href={routes.myHotelBookings} className="text-brand-700 hover:underline">
          ← My reservations
        </Link>
      </p>
      <PageHeader
        title={hotelName(b)}
        description={b.reference ? `Reference ${b.reference}` : "Reference issued after payment"}
        actions={<Badge tone={bookingStatusTone[b.status]}>{b.status}</Badge>}
      />

      <Card className="p-5">
        <dl className="grid gap-4 text-sm sm:grid-cols-3">
          <Item label="Check-in" value={`${formatDate(b.checkInDate)}${b.policy?.checkInTime ? `, from ${b.policy.checkInTime}` : ""}`} />
          <Item label="Check-out" value={`${formatDate(b.checkOutDate)}${b.policy?.checkOutTime ? `, by ${b.policy.checkOutTime}` : ""}`} />
          <Item label="Total" value={`${formatMoney(b.totalAmount, b.currency)} · ${b.nights} night${b.nights === 1 ? "" : "s"}`} />
        </dl>
        <h2 className="mt-5 text-sm font-semibold text-ink-900">Rooms and guests</h2>
        <ul className="mt-2 divide-y divide-line text-sm">
          {b.rooms.map((r) => (
            <li key={r.roomId} className="flex flex-col justify-between gap-1 py-2 sm:flex-row">
              <span className="text-ink-900">
                Room {r.roomNumber} · {r.type}
              </span>
              <span className="text-ink-700">
                {r.adults} adult{r.adults === 1 ? "" : "s"}
                {r.childrenAges.length
                  ? `, ${r.childrenAges.length} child${r.childrenAges.length === 1 ? "" : "ren"} (ages ${r.childrenAges.join(", ")})`
                  : ""}{" "}
                · {formatMoney(r.pricePerNight, b.currency)} / night
              </span>
            </li>
          ))}
        </ul>
        {b.policy && (
          <p className="mt-4 text-xs text-ink-500">
            Cancellation refund:{" "}
            {b.policy.cancellationTiers.length
              ? [...b.policy.cancellationTiers]
                  .sort((x, y) => y.daysBefore - x.daysBefore)
                  .map((t) => `${t.daysBefore}+ days before check-in ${t.refundPercentage}%`)
                  .join(" · ")
              : "no refund"}
          </p>
        )}
      </Card>

      <div className="mt-6 space-y-6">
        {b.status === "Pending Payment" && b.holdExpiresAt && <ContinuePayment bookingId={b._id} holdExpiresAt={b.holdExpiresAt} />}
        {canCancel(b) && <CancelReservation bookingId={b._id} />}
        {b.refundId && <RefundStatus refundId={b.refundId} />}
        {b.status === "Completed" && <ReviewSection bookingId={b._id} review={review} />}
      </div>
    </Container>
  );
}

function Item({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-ink-500">{label}</dt>
      <dd className="font-medium text-ink-900">{value}</dd>
    </div>
  );
}

/** HTL-23: there is no "my review" endpoint, so find it by booking id in the hotel's public reviews. */
async function findMyReview(hotelId: string, bookingId: string): Promise<HotelReview | null> {
  // shortcut: scans at most 10 pages (100 reviews); ask the reviews owner for a by-booking lookup if hotels get more.
  for (let page = 1; page <= 10; page++) {
    try {
      const res = await serverFetch<{ items: HotelReview[]; meta?: { totalPages: number } }>(`/hotels/${hotelId}/reviews`, {
        auth: false,
        query: { page },
      });
      const mine = res.items.find((r) => r.bookingId === bookingId);
      if (mine) return mine;
      if (!res.meta || page >= res.meta.totalPages) return null;
    } catch {
      return null;
    }
  }
  return null;
}
