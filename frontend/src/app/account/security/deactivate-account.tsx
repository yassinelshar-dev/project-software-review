"use client";

import { useState } from "react";
import { Alert, Button, ConfirmDialog, TextField } from "@/components/ui";
import { apiFetch } from "@/lib/api/client";
import { ApiError, errorMessage } from "@/lib/api/error";
import { hardNavigate } from "@/lib/navigation";

/**
 * ACC-12: the user closes their own account after confirming with the
 * password. Refused while they have upcoming confirmed bookings.
 */
export function DeactivateAccount() {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function close() {
    setOpen(false);
    setPassword("");
    setError(null);
  }

  async function deactivate() {
    setLoading(true);
    setError(null);
    try {
      await apiFetch("/users/me", { method: "DELETE", body: { password }, redirectOnSessionEnd: false });
      hardNavigate("/login?reason=deactivated");
    } catch (e) {
      setLoading(false);
      if (e instanceof ApiError && e.fieldErrors.password) setError(e.fieldErrors.password);
      else setError(errorMessage(e));
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-700">
        Deactivating closes your account and logs you out everywhere. You can&apos;t log in again with this email.
        Your public itineraries, posts and reviews stay visible as from a &ldquo;Deleted user&rdquo;. You can&apos;t
        deactivate while you have upcoming confirmed bookings.
      </p>
      <Button variant="danger" onClick={() => setOpen(true)}>
        Deactivate my account
      </Button>
      <ConfirmDialog
        open={open}
        tone="danger"
        title="Deactivate your account?"
        description="This cannot be undone. Enter your password to confirm."
        confirmLabel="Deactivate account"
        loading={loading}
        confirmDisabled={!password}
        onCancel={close}
        onConfirm={deactivate}
      >
        <div className="space-y-3">
          {error && <Alert tone="error">{error}</Alert>}
          <TextField
            label="Password"
            name="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
      </ConfirmDialog>
    </div>
  );
}
