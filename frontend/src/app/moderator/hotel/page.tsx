import type { Metadata } from "next";
import { DashboardShell } from "./dashboard";
import { ProfileForm } from "./profile-form";

export const metadata: Metadata = { title: "My hotel", robots: { index: false } };

/** HTL-01 + GEN-08 (Mohamed Hashad): edit the hotel profile and photos. Dynamic SSR. */
export default function HotelProfilePage() {
  return <DashboardShell tab="profile">{(hotel) => <ProfileForm hotel={hotel} />}</DashboardShell>;
}
