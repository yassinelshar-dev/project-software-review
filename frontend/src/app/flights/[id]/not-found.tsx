import { ButtonLink, Container, EmptyState, PageHeader } from "@/components/ui";
import { routes } from "@/lib/routes";

export default function FlightNotFound() {
  return <Container className="py-8"><PageHeader title="Flight not found" />
    <EmptyState title="This flight is unavailable" description="Check the flight link or return to search to find another flight."
      action={<ButtonLink href={routes.flights} variant="secondary">Search flights</ButtonLink>} />
  </Container>;
}
