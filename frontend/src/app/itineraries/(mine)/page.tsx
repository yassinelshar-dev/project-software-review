import type { Metadata } from "next";
import {
  ButtonLink,
  Card,
  Container,
  EmptyState,
  ErrorState,
  PageHeader,
  Pagination,
} from "@/components/ui";
import { ItineraryCard } from "@/components/shared/itinerary-card";
import { serverFetch } from "@/lib/api/server";
import { ApiError } from "@/lib/api/error";
import type { Paginated } from "@/lib/api/types";
import { routes } from "@/lib/routes";
import { ItineraryDetailsForm } from "./_components/itinerary-details-form";
import type { ItinerarySummary } from "./_components/types";

export const metadata: Metadata = { title: "My itineraries" };

// ITN-03: private, current-user data requires dynamic SSR, never shared ISR caching.
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const query = await searchParams;
  const number = Number(query.page ?? 1);
  const page = Number.isSafeInteger(number) && number > 0 ? number : 1;
  let data: Paginated<ItinerarySummary> | undefined;
  let message = "";
  try {
    data = await serverFetch<Paginated<ItinerarySummary>>("/itineraries", {
      query: { page },
    });
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    message = error.message;
  }
  return (
    <Container className="space-y-6 py-8">
      <PageHeader
        title="My itineraries"
        description="Plan your days, keep costs together, and make room for discovery."
      />
      <Card
        title="Plan a new trip"
        description="Your itinerary starts private. You can share it later."
      >
        <ItineraryDetailsForm />
      </Card>
      {message && (
        <ErrorState
          message={message}
          action={
            <ButtonLink href={routes.myItineraries}>Try again</ButtonLink>
          }
        />
      )}
      {data && (
        <>
          <h2 className="text-lg font-semibold text-ink-900">Your trips</h2>
          {data.items.length ? (
            <div className="stagger grid gap-4 sm:grid-cols-2">
              {data.items.map((itinerary) => (
                <ItineraryCard
                  key={itinerary.id}
                  itinerary={itinerary}
                  audience="owner"
                />
              ))}
            </div>
          ) : (
            <EmptyState
              title="No itineraries here yet"
              description="Create your first trip using the form above."
            />
          )}
          <Pagination meta={data.meta} basePath={routes.myItineraries} />
        </>
      )}
    </Container>
  );
}
