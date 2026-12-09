import { ButtonLink, Container, EmptyState } from "@/components/ui";
import { routes } from "@/lib/routes";

export default function PostNotFound() {
  return (
    <Container size="md" className="py-16">
      <EmptyState
        icon="📄"
        title="Post not found"
        description="This blog post may have been deleted, hidden by moderation, or is still a private draft."
        action={<ButtonLink href={routes.blog}>Back to Blog</ButtonLink>}
      />
    </Container>
  );
}
