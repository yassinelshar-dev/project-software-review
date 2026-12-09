"use client";

import { useEffect } from "react";
import { LoadingState } from "@/components/ui";
import { refreshSession } from "@/lib/api/client";
import { safeReturnTo } from "@/lib/routes";
import { hardNavigate } from "@/lib/navigation";

/**
 * Reached when a protected page had no valid access token. The browser holds
 * the refresh cookie (sent only to /api/auth), so it renews the session here
 * and returns to the page; if the session has ended it goes to the login page
 * and comes back after logging in (ACC-06, ACC-10).
 */
export default function SessionRefreshPage() {
  useEffect(() => {
    const returnTo = safeReturnTo(new URLSearchParams(window.location.search).get("returnTo")) ?? "/";
    void refreshSession().then((ok) => {
      if (ok) hardNavigate(returnTo, { replace: true });
      else hardNavigate(`/login?returnTo=${encodeURIComponent(returnTo)}&reason=required`, { replace: true });
    });
  }, []);
  return <LoadingState label="Checking your session…" />;
}
