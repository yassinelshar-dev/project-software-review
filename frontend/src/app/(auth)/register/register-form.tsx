"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Alert, Button, CheckboxField, TextField } from "@/components/ui";
import { apiFetch } from "@/lib/api/client";
import { ApiError, errorMessage } from "@/lib/api/error";
import { isValidEmail, PASSWORD_HINT, passwordProblem } from "@/lib/auth/password";
import { routes } from "@/lib/routes";

interface Values {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
  acceptTerms: boolean;
}

function validate(v: Values): Record<string, string> {
  const errs: Record<string, string> = {};
  if (v.name.trim().length < 2) errs.name = "Name must be at least 2 characters long";
  if (v.name.trim().length > 100) errs.name = "Name must be at most 100 characters long";
  if (!isValidEmail(v.email)) errs.email = "Please enter a valid email address";
  const pw = passwordProblem(v.password);
  if (pw) errs.password = pw;
  if (v.confirmPassword !== v.password) errs.confirmPassword = "Passwords do not match";
  if (!v.acceptTerms) errs.acceptTerms = "You must accept the terms to create an account";
  return errs;
}

export function RegisterForm() {
  const router = useRouter();
  const [v, setV] = useState<Values>({ name: "", email: "", password: "", confirmPassword: "", acceptTerms: false });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const set = <K extends keyof Values>(k: K, value: Values[K]) => {
    setV((old) => ({ ...old, [k]: value }));
    if (errors[k]) {
      setErrors((old) => {
        const next = { ...old };
        delete next[k];
        return next;
      });
    }
  };

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const errs = validate(v);
    setErrors(errs);
    setFormError(null);
    if (Object.keys(errs).length) return;

    setLoading(true);
    try {
      await apiFetch("/auth/register", {
        method: "POST",
        body: { name: v.name.trim(), email: v.email.trim(), password: v.password, acceptTerms: v.acceptTerms },
      });
      router.push(`/login?reason=registered&email=${encodeURIComponent(v.email.trim())}`);
    } catch (err) {
      setLoading(false);
      if (err instanceof ApiError) {
        if (err.code === "EMAIL_ALREADY_REGISTERED") {
          setErrors({ email: err.message });
          return;
        }
        if (Object.keys(err.fieldErrors).length) {
          setErrors(err.fieldErrors);
          return;
        }
      }
      setFormError(errorMessage(err));
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      {formError && <Alert tone="error">{formError}</Alert>}
      <TextField label="Full name" name="name" autoComplete="name" required value={v.name} onChange={(e) => set("name", e.target.value)} error={errors.name} />
      <TextField label="Email" name="email" type="email" autoComplete="email" required value={v.email} onChange={(e) => set("email", e.target.value)} error={errors.email} />
      <TextField
        label="Password"
        name="password"
        type="password"
        autoComplete="new-password"
        required
        hint={PASSWORD_HINT}
        value={v.password}
        onChange={(e) => set("password", e.target.value)}
        error={errors.password}
      />
      <TextField
        label="Confirm password"
        name="confirmPassword"
        type="password"
        autoComplete="new-password"
        required
        value={v.confirmPassword}
        onChange={(e) => set("confirmPassword", e.target.value)}
        error={errors.confirmPassword}
      />
      <CheckboxField
        name="acceptTerms"
        checked={v.acceptTerms}
        onChange={(e) => set("acceptTerms", e.target.checked)}
        error={errors.acceptTerms}
        label={
          <>
            I accept the{" "}
            <Link href={routes.terms} target="_blank" className="font-medium text-brand-700 hover:underline">
              terms and privacy policy
            </Link>
          </>
        }
      />
      <Button type="submit" loading={loading} className="w-full">
        Create account
      </Button>
    </form>
  );
}
