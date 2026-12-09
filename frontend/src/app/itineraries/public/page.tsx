import type { Metadata } from "next";
import { ComingSoon } from "@/components/shared/coming-soon";

export const metadata: Metadata = { title: "Public itineraries" };

// TODO (Roba Mazen): replace this placeholder with the real page.
export default function Page() {
  return <ComingSoon title="Public itineraries" owner="Roba Mazen" requirements="ITN-20, ITN-21" />;
}
