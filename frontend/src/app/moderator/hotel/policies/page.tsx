import type { Metadata } from "next";
import { DashboardShell } from "../dashboard";
import { PoliciesForm } from "../policies-form";

export const metadata: Metadata = { title: "Hotel policies", robots: { index: false } };

/** HTL-09 / HTL-10 (Mohamed Hashad): check-in/out times and cancellation tiers. */
export default function HotelPoliciesPage() {
  return (
    <DashboardShell tab="policies">{(hotel) => <PoliciesForm hotelId={hotel._id} policy={hotel.policy} />}</DashboardShell>
  );
}
