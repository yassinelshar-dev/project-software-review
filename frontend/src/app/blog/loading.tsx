import { Container, LoadingState } from "@/components/ui";

export default function BlogLoading() {
  return (
    <Container className="py-12">
      <LoadingState label="Loading blog posts…" />
    </Container>
  );
}
