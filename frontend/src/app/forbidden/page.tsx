import type { Metadata } from "next";
import { ButtonLink, Container, EmptyState } from "@/components/ui";

export const metadata: Metadata = { title: "Access denied" };

export default function ForbiddenPage() {
  return (
    <Container className="py-16">
      <EmptyState
        icon="🔒"
        title="You don't have access to this page"
        description="This area is for a different type of account. If you think this is a mistake, log in with the right account."
        action={<ButtonLink href="/">Back to the home page</ButtonLink>}
      />
    </Container>
  );
}
