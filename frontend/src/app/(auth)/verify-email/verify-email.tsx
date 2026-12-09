"use client";

import { useEffect, useRef, useState } from "react";
import { Alert, ButtonLink, LoadingState } from "@/components/ui";
import { apiFetch } from "@/lib/api/client";
import { errorMessage } from "@/lib/api/error";
import { routes } from "@/lib/routes";

/**
 * Verifies in the browser (not during server rendering), so mail scanners that
 * open links without running JavaScript cannot use up the one-time token.
 */
export function VerifyEmail({ token }: { token: string | null }) {
  const [state, setState] = useState<{ status: "working" | "done" | "failed"; message?: string }>(
    token ? { status: "working" } : { status: "failed", message: "This link is incomplete. Please open the link from the email again." },
  );
  const started = useRef(false);

  useEffect(() => {
    if (!token || started.current) return; // once, even in React dev double-effects
    started.current = true;
    apiFetch("/auth/verify-email", { method: "POST", body: { token }, redirectOnSessionEnd: false })
      .then(() => setState({ status: "done" }))
      .catch((e: unknown) => setState({ status: "failed", message: errorMessage(e) }));
  }, [token]);

  if (state.status === "working") return <LoadingState label="Verifying your email…" />;
  if (state.status === "done") {
    return (
      <div className="space-y-4">
        <Alert tone="success" title="Your email is verified">
          You can now book flights and hotels.
        </Alert>
        <ButtonLink href={routes.home} className="w-full">
          Continue
        </ButtonLink>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <Alert tone="error" title="We couldn't verify your email">
        {state.message} You can request a new link from your profile.
      </Alert>
      <ButtonLink href={routes.account} variant="secondary" className="w-full">
        Go to my profile
      </ButtonLink>
    </div>
  );
}
