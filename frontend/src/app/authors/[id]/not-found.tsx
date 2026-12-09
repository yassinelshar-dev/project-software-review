import { ButtonLink, Container, EmptyState } from "@/components/ui";
import { routes } from "@/lib/routes";

export default function AuthorNotFound() {
  return (
    <Container size="md" className="py-16">
      <EmptyState
        icon="👤"
        title="Author not found"
        description="This author profile does not exist or the account has been deactivated."
        action={<ButtonLink href={routes.blog}>Back to Blog</ButtonLink>}
      />
    </Container>
  );
}
