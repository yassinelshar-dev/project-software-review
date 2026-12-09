import type { Metadata } from "next";
import { Alert, ButtonLink, Container, EmptyState, ErrorState, PageHeader } from "@/components/ui";
import { FlightSearchForm } from "@/components/flights/flight-search-form";
import { FlightSearchResults } from "@/components/flights/flight-search-results";
import { ApiError, errorMessage } from "@/lib/api/error";
import { serverFetch } from "@/lib/api/server";
import { searchAirports } from "@/lib/flights/airports";
import { parseFlightSearch } from "@/lib/flights/search";
import type { FlightSearchResponse } from "@/lib/flights/search-types";
import { routes } from "@/lib/routes";

export const metadata: Metadata = {
  title: "Search flights",
  description: "Search one-way and round-trip flights, compare available cabins and EGP fares, and choose flights for your whole party.",
};

/** FLT-11/12: async searchParams and no-store public API requests give dynamic SSR. */
export default async function FlightsPage({ searchParams }: PageProps<"/flights">) {
  const state = parseFlightSearch(await searchParams, searchAirports);
  const { query, values } = state;
  const errors = { ...state.errors };
  let data: FlightSearchResponse | null = null;
  let failure: string | null = null;
  if (query) {
    try {
      data = await serverFetch<FlightSearchResponse>("/flights/search", { auth: false, cache: "no-store", query });
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      Object.assign(errors, error.fieldErrors);
      failure = errorMessage(error);
    }
  }
  const retryHref = query ? `${routes.flights}?${new URLSearchParams(Object.entries(query).map(([key, value]) => [key, String(value)]))}` : routes.flights;
  // Keep selections across pages, but reset when any search criterion changes.
  const selectionKey = query ? JSON.stringify({ ...query, page: undefined }) : "";
  return (
    <Container className="space-y-6 py-8">
      <PageHeader title="Search flights" description="Choose your route, compare cabins, and find flights for everyone travelling." />
      {Object.keys(errors).length > 0 && <Alert tone="error" title="Check your search">Correct the highlighted fields and search again.{Object.entries(errors).filter(([key]) => !(key in values)).map(([key, message]) => <p key={key}>{message}</p>)}</Alert>}
      <FlightSearchForm key={JSON.stringify(values)} values={values} errors={errors} />
      {failure ? <ErrorState title="Could not load flights" message={failure} action={<ButtonLink href={retryHref} variant="secondary">Try search again</ButtonLink>} />
        : !state.attempted ? <EmptyState title="Find your next flight" description="Choose official airports, travel dates and passengers to see available flights." />
        : data && query ? <FlightSearchResults key={selectionKey} data={data} query={query} /> : null}
    </Container>
  );
}
