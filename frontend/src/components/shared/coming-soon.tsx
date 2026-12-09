import { Container, EmptyState, PageHeader } from "@/components/ui";

/**
 * Temporary page body for an area a teammate is building.
 * TODO (owner): replace the whole page.tsx with your real page.
 */
export function ComingSoon({ title, owner, requirements }: { title: string; owner: string; requirements?: string }) {
  return (
    <Container className="py-8">
      <PageHeader title={title} />
      <EmptyState
        icon="🛠️"
        title="This page is being built"
        description={`${owner} is building this part${requirements ? ` (${requirements})` : ""}.`}
      />
    </Container>
  );
}
