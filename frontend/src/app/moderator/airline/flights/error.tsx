"use client";
import { Button, Container, ErrorState, PageHeader } from "@/components/ui";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return <Container className="py-8"><PageHeader title="Manage flights and cabins" /><ErrorState message="Could not load flight management." action={<Button onClick={reset}>Try again</Button>} /></Container>;
}
