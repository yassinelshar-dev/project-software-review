import type { Metadata } from "next";
import {
  Alert,
  ButtonLink,
  Container,
  ErrorState,
  PageHeader,
} from "@/components/ui";
import { serverFetch } from "@/lib/api/server";
import { ApiError } from "@/lib/api/error";
import { routes } from "@/lib/routes";
import { Editor } from "../_components/editor";
import { BudgetView } from "../_components/budget-view";
import { Suggestions } from "../_components/suggestions";
import { DeleteButton } from "../_components/delete-button";
import { PdfDownload } from "../_components/pdf-download";
import type { ItineraryDetail, BudgetSummary } from "../_components/types";

export const metadata: Metadata = {
  title: "Plan your itinerary",
  robots: { index: false, follow: false },
};

// Private itinerary data uses dynamic SSR with authenticated serverFetch; interactive forms are isolated below.
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ currency?: string }>;
}) {
  const { id } = await params;
  const { currency } = await searchParams;
  let itinerary: ItineraryDetail;
  try {
    itinerary = await serverFetch<ItineraryDetail>(
      `/itineraries/${encodeURIComponent(id)}`,
    );
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    return (
      <Container className="py-8">
        <PageHeader title="Itinerary unavailable" />
        <ErrorState
          message={error.message}
          action={
            <ButtonLink href={routes.myItineraries}>
              Back to my itineraries
            </ButtonLink>
          }
        />
      </Container>
    );
  }
  let budget: BudgetSummary | undefined;
  let budgetError: string | undefined;
  try {
    budget = await serverFetch<BudgetSummary>(
      `/itineraries/${itinerary.id}/budget-summary`,
      { query: { currency } },
    );
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    budgetError = error.message;
  }
  return (
    <Container className="space-y-6 py-8">
      <PageHeader
        title={<span className="break-words">{itinerary.title}</span>}
        description={`${itinerary.dayCount} days · ${itinerary.visibility}`}
        actions={
          <>
            <ButtonLink variant="secondary" href={routes.myItineraries}>
              All itineraries
            </ButtonLink>
            <PdfDownload id={itinerary.id} />
          </>
        }
      />
      {itinerary.clonedFrom && (
        <Alert>
          Cloned from an itinerary by{" "}
          {itinerary.clonedFrom.authorName ?? "the original author"}. This is
          your independent copy.
        </Alert>
      )}
      <BudgetView
        key={currency ?? "preferred"}
        id={itinerary.id}
        budget={budget}
        error={budgetError}
        currency={budget?.currency ?? currency ?? "EGP"}
      />
      <Suggestions
        key={JSON.stringify(itinerary.groups)}
        itinerary={itinerary}
      />
      <Editor itinerary={itinerary} />
      <DeleteButton
        path={`/itineraries/${itinerary.id}`}
        label="Delete itinerary"
        description="This permanently removes your itinerary, its days, activities, and costs. Other people's existing clones remain unchanged."
        returnTo={routes.myItineraries}
      />
    </Container>
  );
}
