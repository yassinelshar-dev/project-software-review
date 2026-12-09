import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ButtonLink, Container, PageHeader } from "@/components/ui";
import { BookingDetails } from "@/components/flights/booking-details";
import { serverFetch } from "@/lib/api/server";
import { ApiError } from "@/lib/api/error";
import { flightLinks } from "@/lib/flights/links";
import type { FlightBookingItem } from "@/lib/flights/types";
import { BookingActions } from "./booking-actions";

// Rendering: dynamic SSR. Private data of the logged-in user, fetched per request.
export const metadata: Metadata = { title: "Flight booking", robots: { index: false } };

export default async function FlightBookingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let booking: FlightBookingItem;
  try {
    booking = await serverFetch<FlightBookingItem>(`/flight-bookings/${id}`);
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 400)) notFound();
    throw e;
  }
  return (
    <Container size="md" className="space-y-5 py-8">
      <PageHeader
        title="Flight booking"
        actions={
          <ButtonLink href={flightLinks.myBookings()} variant="ghost">
            ← My flight bookings
          </ButtonLink>
        }
      />
      <BookingDetails booking={booking} />
      <BookingActions
        bookingId={booking._id}
        status={booking.status}
        departureTime={booking.departureTime}
        roundTrip={!!booking.returnSegment}
      />
    </Container>
  );
}
