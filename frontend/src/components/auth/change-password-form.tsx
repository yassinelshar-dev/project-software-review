"use client";

import { useState, type FormEvent } from "react";
import { Alert, Button, TextField, useToast } from "@/components/ui";
import { apiFetch } from "@/lib/api/client";
import { ApiError, errorMessage } from "@/lib/api/error";
import type { User } from "@/lib/api/types";
import { PASSWORD_HINT, passwordProblem } from "@/lib/auth/password";

/**
 * ACC-08 change password (and the forced change of ACC-07a/ACC-13). Other
 * sessions are logged out by the backend; this one stays logged in.
 */
export function ChangePasswordForm({ onChanged, submitLabel = "Change password" }: { onChanged?: (user: User) => void; submitLabel?: string }) {
  const toast = useToast();
  const [v, setV] = useState({ currentPassword: "", newPassword: "", confirm: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!v.currentPassword) errs.currentPassword = "Current password is required";
    const pw = passwordProblem(v.newPassword);
    if (pw) errs.newPassword = pw;
    else if (v.newPassword === v.currentPassword) errs.newPassword = "The new password must be different from the current one";
    if (v.confirm !== v.newPassword) errs.confirm = "Passwords do not match";
    setErrors(errs);
    setFormError(null);
    if (Object.keys(errs).length) return;

    setLoading(true);
    try {
      const user = await apiFetch<User>("/auth/change-password", {
        method: "PATCH",
        body: { currentPassword: v.currentPassword, newPassword: v.newPassword },
      });
      setV({ currentPassword: "", newPassword: "", confirm: "" });
      toast.success("Your password was changed. Other devices were logged out.");
      onChanged?.(user);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === "INVALID_CURRENT_PASSWORD") setErrors({ currentPassword: err.message });
        else if (err.code === "PASSWORD_UNCHANGED") setErrors({ newPassword: err.message });
        else if (Object.keys(err.fieldErrors).length) setErrors(err.fieldErrors);
        else setFormError(err.message);
      } else setFormError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      {formError && <Alert tone="error">{formError}</Alert>}
      <TextField
        label="Current password"
        name="currentPassword"
        type="password"
        autoComplete="current-password"
        required
        value={v.currentPassword}
        onChange={(e) => setV({ ...v, currentPassword: e.target.value })}
        error={errors.currentPassword}
      />
      <TextField
        label="New password"
        name="newPassword"
        type="password"
        autoComplete="new-password"
        required
        hint={PASSWORD_HINT}
        value={v.newPassword}
        onChange={(e) => setV({ ...v, newPassword: e.target.value })}
        error={errors.newPassword}
      />
      <TextField
        label="Confirm new password"
        name="confirm"
        type="password"
        autoComplete="new-password"
        required
        value={v.confirm}
        onChange={(e) => setV({ ...v, confirm: e.target.value })}
        error={errors.confirm}
      />
      <Button type="submit" loading={loading}>
        {submitLabel}
      </Button>
    </form>
  );
}
