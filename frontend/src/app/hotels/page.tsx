import type { Metadata } from "next";
import { Alert, ButtonLink, Container, EmptyState, ErrorState, PageHeader, Pagination } from "@/components/ui";
import { HotelSearchForm } from "@/components/hotels/hotel-search-form";
import { HotelResultCard } from "@/components/hotels/hotel-result-card";
import { ApiError, errorMessage } from "@/lib/api/error";
import { serverFetch } from "@/lib/api/server";
import { formatDate } from "@/lib/format";
import { hotelDestinations } from "@/lib/hotels/destinations";
import { parseHotelSearch } from "@/lib/hotels/search";
import type { HotelSearchResponse } from "@/lib/hotels/types";
import { routes } from "@/lib/routes";

export const metadata: Metadata = {
  title: "Search hotels",
  description: "Find hotels by city or country, compare available rooms, nightly prices and guest ratings, and choose your stay.",
};

/** HTL-11/12: dynamic SSR from async searchParams; availability is fetched fresh for every search. */
export default async function HotelsPage({ searchParams }: PageProps<"/hotels">) {
  const today = new Date().toISOString().slice(0, 10);
  const state = parseHotelSearch(await searchParams, hotelDestinations, today);
  const { query, values } = state;
  const errors = { ...state.errors };
  let data: HotelSearchResponse | null = null;
  let failure: string | null = null;
  if (query) {
    try {
      data = await serverFetch<HotelSearchResponse>("/hotels/search", { auth: false, cache: "no-store", query });
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      Object.assign(errors, error.fieldErrors);
      failure = errorMessage(error);
    }
  }
  const retryHref = query ? `${routes.hotels}?${new URLSearchParams(Object.entries(query).map(([key, value]) => [key, String(value)]))}` : routes.hotels;

  return (
    <Container className="space-y-6 py-8">
      <PageHeader title="Search hotels" description="A good stay starts with the right room. Find options for your dates and your whole group." />
      {Object.keys(errors).length > 0 && (
        <Alert tone="error" title="Check your search">
          Correct the highlighted fields and search again.
          {errors.page && <p>{errors.page}</p>}
          {errors.currency && <p>{errors.currency}</p>}
        </Alert>
      )}
      <div key={JSON.stringify(values)}>
        <HotelSearchForm values={values} errors={errors} today={today} />
      </div>
      {failure ? (
        <ErrorState title="Could not load hotels" message={failure} action={<ButtonLink href={retryHref} variant="secondary">Try search again</ButtonLink>} />
      ) : !state.attempted ? (
        <EmptyState title="Find a stay that fits your trip" description="Choose an official city or country, your dates, and how many guests and rooms you need." icon="⌂" />
      ) : data && query ? (
        <section aria-labelledby="hotel-results-title" className="space-y-4">
          <div>
            <h2 id="hotel-results-title" className="text-xl font-semibold text-ink-900">{data.meta.totalItems} hotel{data.meta.totalItems === 1 ? "" : "s"} found</h2>
            <p className="mt-1 text-sm text-ink-500">{formatDate(query.checkInDate)} – {formatDate(query.checkOutDate)} · {query.guests} guest{query.guests === 1 ? "" : "s"} · {query.rooms} room{query.rooms === 1 ? "" : "s"} requested</p>
            <p className="mt-2 text-xs text-ink-500">Availability can change before you reserve. Choose rooms to see your final reservation total and assign guests.</p>
          </div>
          {data.items.length ? (
            <div className="stagger grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {data.items.map((hotel) => <HotelResultCard key={hotel._id} hotel={hotel} query={query} />)}
            </div>
          ) : (
            <EmptyState
              title={data.meta.totalItems ? "No hotels on this page" : "No hotels found"}
              description={data.meta.totalItems ? "Return to the first page or change your search." : "Try different dates, fewer rooms, a different destination or broader filters."}
              action={data.meta.totalItems ? <ButtonLink href={`${routes.hotels}?${new URLSearchParams(Object.entries({ ...query, page: 1 }).map(([key, value]) => [key, String(value)]))}`} variant="secondary">First page</ButtonLink> : undefined}
            />
          )}
          {data.items.length > 0 && <Pagination meta={data.meta} basePath={routes.hotels} query={query} />}
        </section>
      ) : null}
    </Container>
  );
}
