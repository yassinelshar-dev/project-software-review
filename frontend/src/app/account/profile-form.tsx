"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Alert, Button, SelectField, TextField, useToast } from "@/components/ui";
import { apiFetch } from "@/lib/api/client";
import { ApiError, errorMessage } from "@/lib/api/error";
import { SUPPORTED_CURRENCIES, type User } from "@/lib/api/types";
import { useAuth } from "@/lib/auth/auth-context";

const PHONE = /^\+?[0-9]{7,15}$/;

export function ProfileForm({ user }: { user: User }) {
  const toast = useToast();
  const router = useRouter();
  const { reload } = useAuth();
  const [v, setV] = useState({
    name: user.name,
    phone: user.phone ?? "",
    preferredCurrency: user.preferredCurrency ?? "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const dirty =
    v.name !== user.name || v.phone !== (user.phone ?? "") || v.preferredCurrency !== (user.preferredCurrency ?? "");

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    const name = v.name.trim();
    const phone = v.phone.replace(/[\s-]/g, "");
    if (name.length < 2) errs.name = "Name must be at least 2 characters long";
    if (name.length > 100) errs.name = "Name must be at most 100 characters long";
    if (phone && !PHONE.test(phone)) errs.phone = "Please enter a valid phone number (7 to 15 digits)";
    setErrors(errs);
    setFormError(null);
    if (Object.keys(errs).length) return;

    setLoading(true);
    try {
      await apiFetch<User>("/users/me", {
        method: "PATCH",
        // Empty fields clear the value on the backend (null).
        body: { name, phone: phone || null, preferredCurrency: v.preferredCurrency || null },
      });
      toast.success("Your profile was saved");
      await reload(); // header shows the new name
      router.refresh();
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length) setErrors(err.fieldErrors);
      else setFormError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      {formError && <Alert tone="error">{formError}</Alert>}
      <TextField label="Full name" name="name" autoComplete="name" required value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} error={errors.name} />
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          label="Phone"
          name="phone"
          type="tel"
          autoComplete="tel"
          placeholder="+201001234567"
          hint="Optional. Digits only, may start with +."
          value={v.phone}
          onChange={(e) => setV({ ...v, phone: e.target.value })}
          error={errors.phone}
        />
        <SelectField
          label="Preferred currency"
          name="preferredCurrency"
          hint="Used to show itinerary budgets. Prices are charged in EGP."
          placeholder="No preference"
          options={SUPPORTED_CURRENCIES.map((c) => ({ value: c, label: c }))}
          value={v.preferredCurrency}
          onChange={(e) => setV({ ...v, preferredCurrency: e.target.value })}
          error={errors.preferredCurrency}
        />
      </div>
      <div className="flex gap-2">
        <Button type="submit" loading={loading} disabled={!dirty}>
          Save changes
        </Button>
        {dirty && (
          <Button
            variant="ghost"
            onClick={() => {
              setV({ name: user.name, phone: user.phone ?? "", preferredCurrency: user.preferredCurrency ?? "" });
              setErrors({});
            }}
          >
            Discard
          </Button>
        )}
      </div>
    </form>
  );
}
