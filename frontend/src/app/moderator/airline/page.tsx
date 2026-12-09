import type { Metadata } from "next";
import { ButtonLink, Container, ErrorState, PageHeader } from "@/components/ui";
import { serverFetch } from "@/lib/api/server";
import { ApiError, errorMessage } from "@/lib/api/error";
import { requireRole } from "@/lib/auth/session";
import { UserRole } from "@/lib/api/types";
import type { ManagedAirline } from "@/lib/airline-moderator";
import { routes } from "@/lib/routes";
import { AirlineManagement } from "./airline-management";

export const metadata: Metadata = { title: "My airline" };

export default async function Page() {
  // Protect the read too: layouts/pages can render concurrently.
  await requireRole(UserRole.AIRLINE_MODERATOR);
  let airline: ManagedAirline;
  try {
    airline = await serverFetch<ManagedAirline>("/airlines/mine");
  } catch (error) {
    // Only handle API errors; preserve Next authentication redirects.
    if (!(error instanceof ApiError)) throw error;
    return (
      <Container className="py-8">
        <PageHeader title="My airline" />
        <ErrorState title="Could not load your airline" message={errorMessage(error)}
          action={<ButtonLink href={routes.airlineDashboard}>Try again</ButtonLink>} />
      </Container>
    );
  }
  return <AirlineManagement key={airline._id} initial={airline} />;
}
