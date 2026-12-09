import { Container, LoadingState } from "@/components/ui";

export default function MyPostsLoading() {
  return (
    <Container className="py-12">
      <LoadingState label="Loading your posts…" />
    </Container>
  );
}
