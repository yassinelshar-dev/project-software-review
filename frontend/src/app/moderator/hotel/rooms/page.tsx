import type { Metadata } from "next";
import { DashboardShell } from "../dashboard";
import { RoomsPanel } from "../rooms-panel";

export const metadata: Metadata = { title: "Rooms & availability", robots: { index: false } };

/** HTL-03..HTL-08 (Mohamed Hashad): rooms, prices and bookable / blocked dates. */
export default function HotelRoomsPage() {
  return (
    <DashboardShell tab="rooms">{(hotel) => <RoomsPanel hotelId={hotel._id} currency={hotel.currency} />}</DashboardShell>
  );
}
