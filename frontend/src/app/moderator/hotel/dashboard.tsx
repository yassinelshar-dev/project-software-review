import Link from "next/link";
import { cache, type ReactNode } from "react";
import { Container, EmptyState, ErrorState, PageHeader } from "@/components/ui";
import { ApiError } from "@/lib/api/error";
import { serverFetch } from "@/lib/api/server";
import { cn } from "@/lib/cn";
import { DASHBOARD_TABS, type DashboardTab, type HotelProfile } from "@/lib/hotel-moderator";
import { routes } from "@/lib/routes";

/** The hotel assigned to the logged-in moderator (read once per request). */
const loadMyHotel = cache(async (): Promise<HotelProfile | "none" | "error"> => {
  try {
    const { hotelId } = await serverFetch<{ hotelId: string }>("/hotels/mine");
    return await serverFetch<HotelProfile>(`/hotels/${hotelId}`);
  } catch (e) {
    return e instanceof ApiError && e.status === 404 ? "none" : "error";
  }
});

/**
 * Hotel moderator dashboard frame (Mohamed Hashad: HTL-01..HTL-10, HTL-22, HTL-26):
 * hotel name, section tabs, and the section itself for the moderator's own hotel.
 */
export async function DashboardShell({ tab, children }: { tab: DashboardTab; children: (hotel: HotelProfile) => ReactNode }) {
  const hotel = await loadMyHotel();
  if (typeof hotel === "string") {
    return (
      <Container>
        <PageHeader title="My hotel" />
        {hotel === "none" ? (
          <EmptyState title="No hotel yet" description="No active hotel is assigned to your account. Please contact an administrator." />
        ) : (
          <ErrorState message="We couldn't load your hotel. Please refresh the page." />
        )}
      </Container>
    );
  }

  return (
    <Container>
      <PageHeader
        title={hotel.name}
        description={hotel.address}
        actions={
          <Link href={routes.hotel(hotel._id)} className="text-sm font-medium text-brand-700 hover:underline">
            View public page
          </Link>
        }
      />
      <nav aria-label="Dashboard sections" className="mb-5 flex flex-wrap gap-2">
        {DASHBOARD_TABS.map((t) => (
          <Link
            key={t.value}
            href={t.href}
            className={cn(
              "rounded-lg px-3 py-1.5 text-sm font-medium",
              tab === t.value ? "bg-brand-600 text-white" : "text-ink-700 hover:bg-page",
            )}
            aria-current={tab === t.value ? "page" : undefined}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {children(hotel)}
    </Container>
  );
}

export function one(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}
