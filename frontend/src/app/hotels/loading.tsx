import { Container, LoadingState, PageHeader } from "@/components/ui";

/** GEN-16: Next Form and result-page navigation stream this while fresh availability loads. */
export default function Loading() {
  return (
    <Container className="py-8">
      <PageHeader title="Search hotels" />
      <LoadingState label="Finding hotels for your stay..." />
    </Container>
  );
}
