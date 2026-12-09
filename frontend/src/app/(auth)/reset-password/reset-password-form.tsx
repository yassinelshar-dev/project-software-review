"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Alert, Button, ButtonLink, TextField } from "@/components/ui";
import { apiFetch } from "@/lib/api/client";
import { ApiError, errorMessage } from "@/lib/api/error";
import { PASSWORD_HINT, passwordProblem } from "@/lib/auth/password";
import { routes } from "@/lib/routes";

export function ResetPasswordForm({ token }: { token: string }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<{ text: string; expired: boolean } | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    const pw = passwordProblem(password);
    if (pw) errs.newPassword = pw;
    if (confirm !== password) errs.confirm = "Passwords do not match";
    setErrors(errs);
    setFormError(null);
    if (Object.keys(errs).length) return;

    setLoading(true);
    try {
      await apiFetch("/auth/reset-password", { method: "POST", body: { token, newPassword: password } });
      router.push("/login?reason=reset");
    } catch (err) {
      setLoading(false);
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length && !err.fieldErrors.token) {
        setErrors(err.fieldErrors);
        return;
      }
      const expired = err instanceof ApiError && (err.code === "INVALID_EMAIL_TOKEN" || !!err.fieldErrors.token);
      setFormError({ text: errorMessage(err), expired });
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      {formError && (
        <div className="space-y-3">
          <Alert tone="error">{formError.text}</Alert>
          {formError.expired && (
            <ButtonLink href={routes.forgotPassword} variant="secondary" className="w-full">
              Request a new link
            </ButtonLink>
          )}
        </div>
      )}
      <TextField
        label="New password"
        name="newPassword"
        type="password"
        autoComplete="new-password"
        required
        hint={PASSWORD_HINT}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        error={errors.newPassword}
      />
      <TextField
        label="Confirm new password"
        name="confirm"
        type="password"
        autoComplete="new-password"
        required
        value={confirm}
        onChange={(e) => setConfirm(e.target.value)}
        error={errors.confirm}
      />
      <Button type="submit" loading={loading} className="w-full">
        Change password
      </Button>
    </form>
  );
}
