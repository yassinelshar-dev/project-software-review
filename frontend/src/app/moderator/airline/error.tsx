"use client";

import { Button, Container, ErrorState } from "@/components/ui";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return <Container className="py-8"><ErrorState title="Could not load airline management"
    message="Please try again. If access is restricted, contact your administrator."
    action={<Button onClick={reset}>Try again</Button>} /></Container>;
}
