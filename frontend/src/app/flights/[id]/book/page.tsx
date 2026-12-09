import type { Metadata } from "next";
import { ButtonLink, Container, ErrorState, PageHeader } from "@/components/ui";
import { flightLinks } from "@/lib/flights/links";
import { BookFlightFlow } from "./book-flow";

// Rendering: dynamic SSR. The layout reads the login cookie, so this page is rendered per
// request and is never cached. Only the form and payment parts are Client Components.
export const metadata: Metadata = { title: "Book your flight", robots: { index: false } };

type SearchParams = Record<string, string | string[] | undefined>;
const OBJECT_ID = /^[a-f\d]{24}$/i;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function BookFlightPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const cabin = first(sp.cabin).trim();
  const seats = Number(first(sp.passengers) || "1");
  const returnRaw = first(sp.returnId);
  const returnId = OBJECT_ID.test(returnRaw) ? returnRaw : undefined;
  const valid =
    OBJECT_ID.test(id) && cabin.length > 0 && cabin.length <= 30 && Number.isInteger(seats) && seats >= 1 && seats <= 9;

  return (
    <Container size="md" className="py-8">
      <PageHeader title="Book your flight" />
      {valid ? (
        <BookFlightFlow flightId={id} cabin={cabin} seats={seats} returnId={returnId} />
      ) : (
        <ErrorState
          title="This booking link is not valid"
          message="Choose a flight from the search results to start a booking."
          action={
            <ButtonLink href={flightLinks.search} variant="secondary">
              Search flights
            </ButtonLink>
          }
        />
      )}
    </Container>
  );
}