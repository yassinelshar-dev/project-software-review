"use client";

import { useState } from "react";
import { Alert, Button } from "@/components/ui";
import { apiFetch } from "@/lib/api/client";
import { ApiError, errorMessage } from "@/lib/api/error";

/** ACC-02 (bonus): booking is blocked until the email is verified. */
export function ResendVerification({ email }: { email: string }) {
  const [state, setState] = useState<"idle" | "sending" | "sent" | "verified">("idle");
  const [error, setError] = useState<string | null>(null);

  async function resend() {
    setState("sending");
    setError(null);
    try {
      await apiFetch("/auth/resend-verification", { method: "POST" });
      setState("sent");
    } catch (e) {
      if (e instanceof ApiError && e.code === "EMAIL_ALREADY_VERIFIED") setState("verified");
      else {
        setState("idle");
        setError(errorMessage(e));
      }
    }
  }

  if (state === "sent") return <Alert tone="success">We sent a new verification link to {email}. It expires in 24 hours.</Alert>;
  if (state === "verified") return <Alert tone="success">Your email is already verified. Refresh the page.</Alert>;
  return (
    <Alert tone="warning" title="Please verify your email">
      <p>You need a verified email address before you can book flights or hotels. Check your inbox for the link.</p>
      {error && <p className="mt-2 font-medium">{error}</p>}
      <Button variant="secondary" size="sm" className="mt-3" loading={state === "sending"} onClick={resend}>
        Send a new link
      </Button>
    </Alert>
  );
}
