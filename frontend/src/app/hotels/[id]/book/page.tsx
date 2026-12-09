import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Alert, Button, Card, Container, PageHeader, TextField } from "@/components/ui";
import { ApiError, errorMessage } from "@/lib/api/error";
import { serverFetch } from "@/lib/api/server";
import { formatDate } from "@/lib/format";
import { type HotelDetails, isoDay } from "@/lib/hotel-bookings";
import { BookingFlow } from "./booking-flow";

export const metadata: Metadata = { title: "Book your stay", robots: { index: false } };

/**
 * HTL-16 / HTL-18 (Mohamed Hashad): /hotels/[id]/book?checkIn=&checkOut=&rooms=
 * Dynamic SSR: free rooms change every minute, so they are loaded per request;
 * choosing rooms, the hold and payment run in a Client Component.
 */
export default async function BookHotelPage({ params, searchParams }: PageProps<"/hotels/[id]/book">) {
  const { id } = await params;
  const sp = await searchParams;
  const checkIn = isoDay(sp.checkIn);
  const checkOut = isoDay(sp.checkOut);
  const roomsRaw = Array.isArray(sp.rooms) ? sp.rooms[0] : sp.rooms;
  const roomsWanted = Math.min(20, Math.max(1, Number(roomsRaw) || 1));

  let hotel: HotelDetails | null = null;
  let error: string | null = null;
  if (checkIn && checkOut) {
    try {
      hotel = await serverFetch<HotelDetails>(`/hotels/${id}`, { query: { checkInDate: checkIn, checkOutDate: checkOut } });
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.code === "INVALID_ID")) notFound();
      error = errorMessage(e); // past dates, check-out before check-in, hotel not accepting reservations
    }
  }

  if (!hotel) {
    return (
      <Container size="md">
        <PageHeader title="Book your stay" description="Choose your dates to see the rooms that are free." />
        {error && (
          <Alert tone="error" className="mb-4">
            {error}
          </Alert>
        )}
        <StayForm checkIn={checkIn} checkOut={checkOut} rooms={roomsWanted} />
      </Container>
    );
  }

  return (
    <Container>
      <PageHeader
        title={hotel.name}
        description={`${hotel.address} · ${formatDate(checkIn)} – ${formatDate(checkOut)} · ${roomsWanted} room${roomsWanted === 1 ? "" : "s"}`}
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_18rem]">
        <BookingFlow
          hotelId={hotel._id}
          checkIn={checkIn!}
          checkOut={checkOut!}
          roomsWanted={roomsWanted}
          rooms={hotel.availableRooms ?? []}
          currency={hotel.currency}
        />
        <aside className="space-y-4">
          <Card className="p-4">
            <h2 className="text-sm font-semibold text-ink-900">Hotel policies</h2>
            {hotel.policy ? (
              <dl className="mt-2 space-y-1 text-sm text-ink-700">
                <div className="flex justify-between gap-2">
                  <dt>Check-in from</dt>
                  <dd className="font-medium">{hotel.policy.checkInTime ?? "-"}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt>Check-out by</dt>
                  <dd className="font-medium">{hotel.policy.checkOutTime ?? "-"}</dd>
                </div>
                <div className="pt-2">
                  <dt className="font-medium text-ink-900">Cancellation refund</dt>
                  {hotel.policy.cancellationTiers.length ? (
                    [...hotel.policy.cancellationTiers]
                      .sort((a, b) => b.daysBefore - a.daysBefore)
                      .map((t) => (
                        <dd key={t.daysBefore}>
                          {t.daysBefore}+ days before check-in: {t.refundPercentage}%
                        </dd>
                      ))
                  ) : (
                    <dd>No refund on cancellation.</dd>
                  )}
                </div>
              </dl>
            ) : (
              <p className="mt-2 text-sm text-ink-500">The hotel has not published its policies yet.</p>
            )}
          </Card>
          <Card className="p-4">
            <h2 className="mb-2 text-sm font-semibold text-ink-900">Change your stay</h2>
            <StayForm checkIn={checkIn} checkOut={checkOut} rooms={roomsWanted} compact />
          </Card>
        </aside>
      </div>
    </Container>
  );
}

/** A plain GET form: works without JavaScript and keeps the agreed URL (routes.bookHotel). */
function StayForm({ checkIn, checkOut, rooms, compact }: { checkIn: string | null; checkOut: string | null; rooms: number; compact?: boolean }) {
  return (
    <form method="get" className={compact ? "space-y-3" : "grid gap-4 sm:grid-cols-3"}>
      <TextField label="Check-in" name="checkIn" type="date" required defaultValue={checkIn ?? ""} />
      <TextField label="Check-out" name="checkOut" type="date" required defaultValue={checkOut ?? ""} />
      <TextField label="Rooms" name="rooms" type="number" min={1} max={20} required defaultValue={String(rooms)} />
      <div className={compact ? "" : "sm:col-span-3"}>
        <Button type="submit" variant={compact ? "secondary" : "primary"}>
          {compact ? "Update" : "Show free rooms"}
        </Button>
      </div>
    </form>
  );
}
