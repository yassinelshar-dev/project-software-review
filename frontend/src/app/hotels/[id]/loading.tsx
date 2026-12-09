import { Container, LoadingState, PageHeader } from "@/components/ui";
export default function Loading() { return <Container className="py-8"><PageHeader title="Hotel details" /><LoadingState label="Loading hotel details..." /></Container>; }
