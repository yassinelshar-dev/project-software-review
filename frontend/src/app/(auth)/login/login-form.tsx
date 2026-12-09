"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Alert, Button, TextField } from "@/components/ui";
import { apiFetch } from "@/lib/api/client";
import { ApiError, errorMessage } from "@/lib/api/error";
import type { LoginResponse } from "@/lib/api/types";
import { isValidEmail } from "@/lib/auth/password";
import { homeFor, routes, safeReturnTo } from "@/lib/routes";
import { hardNavigate } from "@/lib/navigation";

export function LoginForm({
  returnTo,
  notice,
  defaultEmail,
}: {
  returnTo: string | null;
  notice?: { tone: "info" | "success" | "warning"; text: string };
  defaultEmail: string;
}) {
  const [email, setEmail] = useState(defaultEmail);
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!isValidEmail(email)) errs.email = "Please enter a valid email address";
    if (!password) errs.password = "Password is required";
    setFieldErrors(errs);
    setFormError(null);
    if (Object.keys(errs).length) return;

    setLoading(true);
    try {
      const res = await apiFetch<LoginResponse>("/auth/login", {
        method: "POST",
        body: { email: email.trim(), password, ...(returnTo ? { returnTo } : {}) },
      });
      // ACC-07a / ACC-13: a temporary password must be changed first.
      const dest = res.mustChangePassword
        ? routes.changePassword
        : (safeReturnTo(res.returnTo) ?? homeFor(res.user.role));
      // Full page load, so every server component sees the new session.
      hardNavigate(dest);
    } catch (err) {
      setLoading(false);
      setPassword("");
      if (err instanceof ApiError && err.code === "VALIDATION_FAILED") setFieldErrors(err.fieldErrors);
      // INVALID_CREDENTIALS is deliberately generic; locked/suspended/deactivated explain themselves (ACC-04, ACC-05).
      setFormError(errorMessage(err));
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
      {formError && <Alert tone="error">{formError}</Alert>}
      <TextField
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        error={fieldErrors.email}
      />
      <TextField
        label="Password"
        name="password"
        type="password"
        autoComplete="current-password"
        required
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        error={fieldErrors.password}
      />
      <div className="flex justify-end">
        <Link href={routes.forgotPassword} className="text-sm font-medium text-brand-700 hover:underline">
          Forgot your password?
        </Link>
      </div>
      <Button type="submit" loading={loading} className="w-full">
        Log in
      </Button>
    </form>
  );
}
