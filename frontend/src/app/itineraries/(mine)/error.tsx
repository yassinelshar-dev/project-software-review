"use client";
import { Button, Container, ErrorState } from "@/components/ui";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <Container className="py-8">
      <ErrorState
        message="The itinerary could not be loaded. Please try again."
        action={<Button onClick={reset}>Try again</Button>}
      />
    </Container>
  );
}
