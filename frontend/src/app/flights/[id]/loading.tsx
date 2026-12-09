import { Container, LoadingState, PageHeader } from "@/components/ui";

export default function FlightDetailsLoading() {
  return <Container className="py-8"><PageHeader title="Flight details" /><LoadingState label="Loading flight details…" /></Container>;
}
