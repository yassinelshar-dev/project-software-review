"use client";

import { useEffect } from "react";
import { Button, ButtonLink, Container, ErrorState } from "@/components/ui";

/** Catches errors in any page below the root layout (GEN-16 recovery). */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <Container className="py-16">
      <ErrorState
        message="This page could not be loaded. Please try again; if it keeps happening, come back later."
        action={
          <div className="flex gap-2">
            <Button onClick={reset}>Try again</Button>
            <ButtonLink href="/" variant="secondary">Home</ButtonLink>
          </div>
        }
      />
    </Container>
  );
}
