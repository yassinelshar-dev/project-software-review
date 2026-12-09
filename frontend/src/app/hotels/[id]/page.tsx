import type { Metadata } from "next";
import { cache } from "react";
import Form from "next/form";
import { notFound } from "next/navigation";
import { Alert, Badge, Button, ButtonLink, Card, Container, EmptyState, ErrorState, PageHeader, Pagination, TextField } from "@/components/ui";
import { FavouriteButton } from "@/components/shared/favourite-button";
import { HotelGallery } from "@/components/hotel-details/gallery";
import { RoomPages } from "@/components/hotel-details/room-pages";
import { serverFetch } from "@/lib/api/server";
import { ApiError, errorMessage } from "@/lib/api/error";
import type { Paginated } from "@/lib/api/types";
import type { FreeRoom, HotelDetails, HotelReview } from "@/lib/hotel-bookings";
import { parseStay } from "@/lib/hotel-details/query";
import { formatDate, formatMoney } from "@/lib/format";
import { routes } from "@/lib/routes";
import reference from "@/app/itineraries/(mine)/_components/reference-data.json";

interface PublicHotel extends HotelDetails {
  description: string; cityId: string; countryCode: string; amenities: string[];
  averageRating: number | null; ratingCount: number;
}
type Reviews = Paginated<HotelReview> & { averageRating: number | null; ratingCount: number };
// Request-local deduplication between SEO metadata and page; no cross-request availability cache.
const hotelForRequest = cache(async (id: string) => {
  return serverFetch<PublicHotel>(`/hotels/${id}`, { auth: false, cache: "no-store" });
});

export async function generateMetadata({ params }: PageProps<"/hotels/[id]">): Promise<Metadata> {
  const { id } = await params;
  if (!/^[a-f\d]{24}$/i.test(id)) return { title: "Hotel not found", robots: { index: false } };
  try {
    const hotel = await hotelForRequest(id);
    return { title: hotel.name, description: `${hotel.name}: view rooms, guest reviews, amenities and stay policies.`, alternates: { canonical: routes.hotel(hotel._id) } };
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    return { title: "Hotel details", robots: { index: false } };
  }
}

/** HTL-02/15/24: dynamic SSR; public, uncached data, with independent room/review recovery. */
export default async function HotelPage({ params, searchParams }: PageProps<"/hotels/[id]">) {
  const { id } = await params;
  if (!/^[a-f\d]{24}$/i.test(id)) notFound();
  let hotel: PublicHotel;
  try { hotel = await hotelForRequest(id); }
  catch (error) {
    if (!(error instanceof ApiError)) throw error;
    if (error.status === 404 || error.code === "INVALID_ID") notFound();
    return <Container className="py-8"><PageHeader title="Hotel details" /><ErrorState message={errorMessage(error)} action={<ButtonLink href={routes.hotel(id)}>Try again</ButtonLink>} /></Container>;
  }
  const today = new Date().toISOString().slice(0, 10);
  const stay = parseStay(await searchParams, today);
  const [roomRead, reviewRead] = await Promise.allSettled([
    stay.validStay ? serverFetch<FreeRoom[]>(`/hotels/${id}/rooms/available`, { auth: false, query: { checkInDate: stay.checkInDate, checkOutDate: stay.checkOutDate } }) : Promise.resolve(null),
    !stay.errors.page ? serverFetch<Reviews>(`/hotels/${id}/reviews`, { auth: false, query: { page: stay.page } }) : Promise.resolve(null),
  ]);
  for (const read of [roomRead, reviewRead]) if (read.status === "rejected" && !(read.reason instanceof ApiError)) throw read.reason;
  const errors = { ...stay.errors, ...(roomRead.status === "rejected" ? (roomRead.reason as ApiError).fieldErrors : {}) };
  const available = roomRead.status === "fulfilled" ? roomRead.value : null;
  const feedback = reviewRead.status === "fulfilled" ? reviewRead.value : null;
  const roomError = roomRead.status === "rejected" ? errorMessage(roomRead.reason) : null;
  const reviewError = reviewRead.status === "rejected" ? errorMessage(reviewRead.reason) : null;
  const city = reference.Cities.find((item) => item.city_id === hotel.cityId)?.name ?? hotel.cityId;
  const country = reference.Countries.find((item) => item.code === hotel.countryCode)?.name ?? hotel.countryCode;
  const base = routes.hotel(id);
  const reviewQuery = { ...stay.query, roomPage: errors.roomPage ? 1 : stay.roomPage };
  const retryQuery = { ...reviewQuery, page: errors.page ? 1 : stay.page };
  const roomMeta = { page: stay.roomPage, pageSize: 10, totalItems: available?.length ?? 0, totalPages: Math.ceil((available?.length ?? 0) / 10) };
  const href = (query: Record<string, string | number>) => `${base}?${new URLSearchParams(Object.entries(query).map(([key, value]) => [key, String(value)]))}`;
  return <Container className="space-y-6 py-8">
    <PageHeader title={hotel.name} description={`${hotel.address} · ${city}, ${country}`} actions={<FavouriteButton type="hotel" targetId={id} />} />
    <Badge>{hotel.starClass}-star classification</Badge>
    <HotelGallery photos={hotel.photos} name={hotel.name} />
    <Card title="About this hotel"><p className="whitespace-pre-wrap break-words text-ink-700">{hotel.description || "No description available."}</p>
      <h2 className="mt-4 font-semibold">Amenities</h2>
      {hotel.amenities.length ? <ul className="mt-2 flex flex-wrap gap-2">{hotel.amenities.map((item, index) => <li key={`${item}:${index}`}><Badge>{item}</Badge></li>)}</ul> : <p className="text-ink-500">No amenities listed.</p>}
    </Card>
    <Card title="Stay policies">
      {hotel.policy ? <div className="space-y-2 text-sm text-ink-700">
        <p>Check-in from {hotel.policy.checkInTime ?? "Not provided"} · Check-out by {hotel.policy.checkOutTime ?? "Not provided"}</p>
        <h3 className="font-semibold">Cancellation refunds</h3>
        {hotel.policy.cancellationTiers.length ? <><ul className="space-y-1">{[...hotel.policy.cancellationTiers].sort((a, b) => b.daysBefore - a.daysBefore).map((tier) => <li key={tier.daysBefore}>{tier.daysBefore}+ days before check-in: {tier.refundPercentage}% refund</li>)}</ul><p>The highest applicable days-before threshold applies; no matching tier means no refund.</p></> : <p>No refund on cancellation.</p>}
      </div> : <p>No stay policies published yet.</p>}
    </Card>
    <Card title="Available rooms" description="Choose dates to see rooms free for the whole stay. Availability may change before reservation.">
      {Object.keys(errors).length > 0 && <Alert tone="error" title="Check your selections">Correct the highlighted fields. {errors.page} {errors.roomPage}</Alert>}
      {/* GET form omits both pagination parameters when the stay changes (GEN-05). */}
      <div key={JSON.stringify(stay.query)} className="mt-4"><Form action={base} className="grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <TextField name="checkInDate" label="Check-in" type="date" min={today} required defaultValue={stay.checkInDate} error={errors.checkInDate} />
        <TextField name="checkOutDate" label="Check-out" type="date" min={stay.checkInDate || today} required defaultValue={stay.checkOutDate} error={errors.checkOutDate} />
        <TextField name="rooms" label="Rooms requested" type="number" min={1} step={1} required defaultValue={String(stay.query.rooms)} error={errors.rooms} />
        <Button type="submit" className="sm:self-end">Show available rooms</Button>
      </Form></div>
      <div className="mt-4 space-y-4">
        {roomError ? <ErrorState message={roomError} action={<ButtonLink href={href(retryQuery)}>Retry availability</ButtonLink>} /> : !stay.hasDates ? <EmptyState title="Choose your stay dates" description="The hotel can be viewed without dates. Select dates above to see available rooms and stay prices." /> : available && !errors.roomPage ? <>
          {!available.length ? <EmptyState title="No rooms available" description="Try different dates." /> : <>
            <p className="text-sm text-ink-500">{available.length} rooms available when checked. Select your rooms and assign guests on the booking page.</p>
            <div className="grid gap-4 md:grid-cols-2">{available.slice((stay.roomPage - 1) * 10, stay.roomPage * 10).map((room) => <Card key={room.roomId} title={`${room.type} · Room ${room.roomNumber}`}>
              <p>{room.beds} beds · Up to {room.maxOccupancy} guests</p>
              <p className="mt-2">{formatMoney(room.pricePerNight, hotel.currency)} / night</p>
              <p>{formatMoney(room.totalPrice, hotel.currency)} for this room’s {room.nights}-night stay</p>
            </Card>)}</div>
            {stay.roomPage > roomMeta.totalPages && <EmptyState title="No rooms on this page" action={<ButtonLink href={href({ ...stay.query, page: errors.page ? 1 : stay.page })}>First room page</ButtonLink>} />}
            {stay.roomPage <= roomMeta.totalPages && <RoomPages meta={roomMeta} base={base} query={{ ...stay.query, page: errors.page ? 1 : stay.page }} />}
            <ButtonLink prefetch={false} href={routes.bookHotel(id, { checkIn: stay.checkInDate, checkOut: stay.checkOutDate, rooms: stay.rooms })}>Choose rooms and guests</ButtonLink>
          </>}
        </> : null}
      </div>
    </Card>
    <Card title="Guest reviews">
      <p className="mb-4">{hotel.averageRating === null ? "No guest ratings yet" : `${hotel.averageRating} / 5 guest rating`} · {hotel.ratingCount} reviews</p>
      {reviewError ? <ErrorState message={reviewError} action={<ButtonLink href={href(retryQuery)}>Retry reviews</ButtonLink>} /> : feedback ? <>
        {!feedback.items.length && <EmptyState title={feedback.meta.totalItems ? "No reviews on this page" : "No reviews yet"} action={feedback.meta.totalItems ? <ButtonLink href={href(reviewQuery)}>First review page</ButtonLink> : undefined} />}
        <div className="space-y-4">{feedback.items.map((review) => <article key={review.id} className="border-b border-line pb-4">
          <h3 className="font-semibold">{review.author.name} · {review.rating} / 5</h3><p className="text-xs text-ink-500">{formatDate(review.createdAt)}</p>
          <p className="mt-2 whitespace-pre-wrap break-words">{review.comment || "No written comment."}</p>
          {review.reply && <blockquote className="mt-3 border-l-2 border-line pl-3"><p className="font-medium">Hotel response</p><p className="whitespace-pre-wrap break-words">{review.reply.body}</p></blockquote>}
        </article>)}</div>
        {feedback.items.length > 0 && <Pagination meta={feedback.meta} basePath={base} query={reviewQuery} />}
      </> : null}
    </Card>
  </Container>;
}
