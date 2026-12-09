"use client";

import { useState, type FormEvent } from "react";
import { Alert, Button, TextField } from "@/components/ui";
import { apiFetch } from "@/lib/api/client";
import { errorMessage } from "@/lib/api/error";
import { isValidEmail } from "@/lib/auth/password";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!isValidEmail(email)) {
      setError("Please enter a valid email address");
      return;
    }
    setError(undefined);
    setLoading(true);
    try {
      // Same answer whether or not the account exists (ACC-07).
      const res = await apiFetch<{ message: string }>("/auth/forgot-password", { method: "POST", body: { email: email.trim() } });
      setSent(res.message);
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  if (sent) {
    return (
      <Alert tone="success" title="Check your inbox">
        {sent} The link works once and expires in 30 minutes.
      </Alert>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      {formError && <Alert tone="error">{formError}</Alert>}
      <TextField label="Email" name="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} error={error} />
      <Button type="submit" loading={loading} className="w-full">
        Send reset link
      </Button>
    </form>
  );
}
