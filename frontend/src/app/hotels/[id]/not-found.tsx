import { ButtonLink, Container, EmptyState, PageHeader } from "@/components/ui";
import { routes } from "@/lib/routes";
export default function NotFound() { return <Container className="py-8"><PageHeader title="Hotel not found" /><EmptyState title="This hotel is unavailable" description="The link may be invalid or the hotel may no longer be listed." action={<ButtonLink href={routes.hotels}>Find hotels</ButtonLink>} /></Container>; }
