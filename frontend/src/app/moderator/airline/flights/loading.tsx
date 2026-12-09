import { Container, LoadingState, PageHeader } from "@/components/ui";
export default function Loading() {
  return <Container className="py-8"><PageHeader title="Manage flights and cabins" /><LoadingState label="Loading your flights…" /></Container>;
}
