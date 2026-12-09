import type { Metadata } from "next";
import { Alert, ButtonLink, Container, PageHeader } from "@/components/ui";
import { ApiError } from "@/lib/api/error";
import type { Paginated } from "@/lib/api/types";
import { UserRole } from "@/lib/api/types";
import { serverFetch } from "@/lib/api/server";
import { requireRole } from "@/lib/auth/session";
import { FLIGHT_STATUSES, managementRoutes, type AssignedAirline, type ManagedFlight } from "@/lib/flights/management";
import { FlightManagement } from "./flight-management";

export const metadata: Metadata = { title: "Manage flights and cabins" };

/** ACC-15 / GEN-05: authenticated dynamic SSR, scoped by the backend's database assignment. */
export default async function Page({ searchParams }: PageProps<"/moderator/airline/flights">) {
  // Layouts/pages may render concurrently: authorize before this page's private reads too.
  await requireRole(UserRole.AIRLINE_MODERATOR);
  const params = await searchParams;
  const page = typeof params.page === "string" ? Number(params.page) : 1;
  const status = typeof params.status === "string" ? params.status : "";
  const invalid = (params.page !== undefined && (typeof params.page !== "string" || !/^\d+$/.test(params.page))) || !Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger((page - 1) * 10) || (params.status !== undefined && typeof params.status !== "string") || (status !== "" && !FLIGHT_STATUSES.includes(status as (typeof FLIGHT_STATUSES)[number]));
  if (invalid) return <Container className="py-8"><PageHeader title="Manage flights" /><Alert tone="error">Invalid page or flight status.</Alert><ButtonLink href={managementRoutes.flights}>Return to flights</ButtonLink></Container>;
  let airline: AssignedAirline | null = null, data: Paginated<ManagedFlight> | null = null, failure: string | null = null;
  try {
    airline = await serverFetch<AssignedAirline>("/airlines/mine");
    data = await serverFetch<Paginated<ManagedFlight>>("/flights/mine", { query: { page, status } });
  } catch (error) {
    if (!(error instanceof ApiError)) throw error; // Preserve framework authentication redirects.
    failure = error.message;
  }
  return <Container className="space-y-6 py-8">
    <PageHeader title="Manage flights and cabins" description={airline ? `${airline.name} · ${airline.currency}` : "Your assigned airline"} />
    <FlightManagement key={`${page}:${status}`} initialAirline={airline} initialData={data} initialError={failure} page={page} status={status} />
  </Container>;
}
