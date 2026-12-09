import type { ReactNode } from "react";
import { UserRole } from "@/lib/api/types";
import { requireRole } from "@/lib/auth/session";
import { ButtonLink, Container } from "@/components/ui";
import { managementRoutes } from "@/lib/flights/management";
import { routes } from "@/lib/routes";

/** Airline moderator dashboard. Dynamic SSR: checks the role on every request. */
export default async function Layout({ children }: { children: ReactNode }) {
  await requireRole(UserRole.AIRLINE_MODERATOR);
  return <>
    <Container className="pt-6"><nav aria-label="Airline management" className="flex flex-wrap gap-2">
      <ButtonLink href={routes.airlineDashboard} variant="secondary" size="sm">Profile and policies</ButtonLink>
      <ButtonLink href={managementRoutes.flights} variant="secondary" size="sm">Flights and cabins</ButtonLink>
    </nav></Container>
    {children}
  </>;
}
