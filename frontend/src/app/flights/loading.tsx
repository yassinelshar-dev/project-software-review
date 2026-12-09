import { Container, LoadingState, PageHeader } from "@/components/ui";

export default function Loading() {
  return <Container className="py-8"><PageHeader title="Search flights" /><LoadingState label="Searching available flights..." /></Container>;
}
