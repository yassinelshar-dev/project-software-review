import type { Metadata } from "next";
import Link from "next/link";
import { Badge, ButtonLink, Card, Container, EmptyState, PageHeader } from "@/components/ui";
import { serverFetch } from "@/lib/api/server";
import type { Paginated } from "@/lib/api/types";
import type { Favourite, FavouriteType } from "@/lib/favourites/types";
import { formatDate } from "@/lib/format";
import { routes } from "@/lib/routes";
import { cn } from "@/lib/cn";
import { favouritesHref } from "@/lib/favourites/href";
import { FavouritesPagination } from "./favourites-pagination";
import { RemoveFavourite } from "./remove-favourite";

export const metadata: Metadata = { title: "Favourites" };

const FILTERS: { value: FavouriteType | undefined; label: string }[] = [
  { value: undefined, label: "All" },
  { value: "hotel", label: "Hotels" },
  { value: "itinerary", label: "Itineraries" },
];

/**
 * BON-02 (bonus): my saved hotels and public itineraries. Owner: Youssef Khafagy.
 * Dynamic SSR: the user's own list, read with their cookies on every request.
 * Newest first, 10 per page (GEN-05), filter by type.
 */
export default async function FavouritesPage({ searchParams }: PageProps<"/favourites">) {
  const sp = await searchParams;
  const type = sp.type === "hotel" || sp.type === "itinerary" ? sp.type : undefined;
  const page = Math.max(1, Number.parseInt(String(sp.page ?? "1"), 10) || 1);
  const data = await serverFetch<Paginated<Favourite>>("/favourites", { query: { page, type } });


  return (
    <Container className="py-8">
      <PageHeader title="Favourites" description="Hotels and public itineraries you saved." />

      <nav aria-label="Filter favourites" className="mb-6 flex flex-wrap gap-2">
        {FILTERS.map((f) => {
          const active = f.value === type;
          return (
            <Link
              key={f.label}
              href={favouritesHref(1, f.value)}
              aria-current={active ? "page" : undefined}
              className={cn(
                "rounded-full border px-4 py-1.5 text-sm font-medium transition-colors",
                active
                  ? "border-brand-600 bg-brand-600 text-white"
                  : "border-line-strong bg-surface text-ink-700 hover:bg-brand-50 hover:text-brand-700",
              )}
            >
              {f.label}
            </Link>
          );
        })}
      </nav>

      {data.items.length === 0 ? (
        <EmptyState
          title={page > 1 ? "Nothing on this page" : type ? `No saved ${type === "hotel" ? "hotels" : "itineraries"} yet` : "No favourites yet"}
          description={
            page > 1
              ? "This page is empty. Go back to the first page."
              : "Tap the heart on a hotel or a public itinerary to save it here."
          }
          action={
            page > 1 ? (
              <ButtonLink href={favouritesHref(1, type)} variant="secondary">
                First page
              </ButtonLink>
            ) : (
              <div className="flex flex-wrap justify-center gap-2">
                <ButtonLink href={routes.hotels}>Find hotels</ButtonLink>
                <ButtonLink href={routes.publicItineraries} variant="secondary">
                  Browse itineraries
                </ButtonLink>
              </div>
            )
          }
        />
      ) : (
        <>
          <ul className="stagger grid gap-4 sm:grid-cols-2">
            {data.items.map((f) => (
              <li key={f.id}>
                <FavouriteCard favourite={f} />
              </li>
            ))}
          </ul>
          <div className="mt-6">
            <FavouritesPagination meta={data.meta} type={type} />
          </div>
        </>
      )}
    </Container>
  );
}

function FavouriteCard({ favourite: f }: { favourite: Favourite }) {
  const isHotel = f.targetType === "hotel";
  const link = isHotel ? routes.hotel(f.targetId) : routes.publicItinerary(f.targetId);
  const label = f.name ?? (isHotel ? "Hotel" : "Itinerary");

  return (
    <Card className="h-full">
      <div className="flex h-full flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <Badge tone={isHotel ? "info" : "neutral"}>{isHotel ? "Hotel" : "Itinerary"}</Badge>
            <h2 className="mt-2 truncate text-base font-semibold text-ink-900">
              {f.available ? (
                <Link href={link} className="hover:text-brand-700 hover:underline">
                  {f.name}
                </Link>
              ) : (
                <span className="text-ink-500">{isHotel ? "Hotel no longer available" : "Itinerary no longer public"}</span>
              )}
            </h2>
          </div>
          <RemoveFavourite type={f.targetType} targetId={f.targetId} name={label} />
        </div>

        {f.available && f.hotel && (
          <p className="text-sm text-ink-700">
            <span aria-label={`${f.hotel.starClass} star hotel`}>{"★".repeat(f.hotel.starClass)}</span>
            <span className="mx-2 text-ink-400">·</span>
            {f.hotel.averageRating !== null ? `Rated ${f.hotel.averageRating.toFixed(1)} / 5` : "Not rated yet"}
          </p>
        )}
        {f.available && f.itinerary && (
          <p className="text-sm text-ink-700">
            By {f.itinerary.authorName}
            <span className="mx-2 text-ink-400">·</span>
            {f.itinerary.dayCount} day{f.itinerary.dayCount === 1 ? "" : "s"}
            <span className="mx-2 text-ink-400">·</span>
            {f.itinerary.countries.join(", ")}
          </p>
        )}
        {!f.available && (
          <p className="text-sm text-ink-500">
            {isHotel
              ? "This hotel is not taking bookings any more. You can remove it from your list."
              : "The author made this itinerary private or it was removed. You can remove it from your list."}
          </p>
        )}

        <p className="mt-auto text-xs text-ink-500">Saved {formatDate(f.savedAt)}</p>
      </div>
    </Card>
  );
}
