import { ButtonLink, Container, EmptyState } from "@/components/ui";

export default function NotFound() {
  return (
    <Container className="py-16">
      <EmptyState
        icon="🧭"
        title="Page not found"
        description="The page you are looking for does not exist or was moved."
        action={<ButtonLink href="/">Back to the home page</ButtonLink>}
      />
    </Container>
  );
}
