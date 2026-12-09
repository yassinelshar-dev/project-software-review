"use client";

import { useState, useTransition, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ApiError } from "@/lib/api/error";
import {
  Alert,
  Button,
  SelectField,
  TextAreaField,
  TextField,
  useToast,
} from "@/components/ui";

export interface Field {
  name: string;
  label: string;
  type?: "text" | "date" | "time" | "number" | "textarea" | "select";
  required?: boolean;
  maxLength?: number;
  min?: number;
  max?: number;
  step?: string;
  options?: { value: string; label: string }[];
  hint?: string;
}
export type Values = Record<string, string>;

// GEN-02/16: local form state and inline validation require a Client Component.
// This component owns presentation only; callers use the team's apiFetch directly.
export function ItineraryForm({
  fields,
  initial = {},
  submitLabel,
  onSubmit,
  validate,
  refresh = true,
  children,
}: {
  fields: Field[];
  initial?: Values;
  submitLabel: string;
  onSubmit: (values: Values) => Promise<void>;
  validate?: (values: Values) => Record<string, string>;
  refresh?: boolean;
  children?: ReactNode;
}) {
  const [values, setValues] = useState<Values>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const toast = useToast();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || pending) return;
    const next: Record<string, string> = {};
    for (const field of fields) {
      const value = (values[field.name] ?? "").trim();
      if (field.required && !value)
        next[field.name] = "This field is required.";
      else if (value && field.type === "number") {
        const number = Number(value);
        if (
          !Number.isFinite(number) ||
          (field.min !== undefined && number < field.min) ||
          (field.max !== undefined && number > field.max)
        )
          next[field.name] =
            `Enter a number${field.min !== undefined ? ` from ${field.min}` : ""}${field.max !== undefined ? ` to ${field.max}` : ""}.`;
        else if (field.step === "1" && !Number.isInteger(number))
          next[field.name] = "Enter a whole number.";
        else if (field.step === "0.01" && !/^\d+(\.\d{1,2})?$/.test(value))
          next[field.name] = "Use at most two decimal places.";
      } else if (
        value &&
        field.type === "date" &&
        (!/^\d{4}-\d{2}-\d{2}$/.test(value) ||
          Number.isNaN(Date.parse(value)) ||
          new Date(value).toISOString().slice(0, 10) !== value)
      )
        next[field.name] = "Enter a valid calendar date.";
      else if (
        value &&
        field.type === "time" &&
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)
      )
        next[field.name] = "Use HH:mm.";
      else if (field.maxLength && value.length > field.maxLength)
        next[field.name] = `Use at most ${field.maxLength} characters.`;
    }
    Object.assign(next, validate?.(values));
    setErrors(next);
    setMessage("");
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      await onSubmit(values);
      if (refresh) {
        toast.success("Changes saved.");
        startTransition(() => router.refresh());
      }
    } catch (error) {
      setMessage(
        error instanceof ApiError
          ? error.message
          : "Could not complete the request. Please try again.",
      );
      if (error instanceof ApiError) setErrors(error.fieldErrors);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form noValidate onSubmit={submit} className="space-y-4">
      {message && <Alert tone="error">{message}</Alert>}
      <fieldset disabled={busy || pending} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          {fields.map((field) => {
            const common = {
              name: field.name,
              label: field.label,
              required: field.required,
              hint: field.hint,
              error: errors[field.name],
              value: values[field.name] ?? "",
              onChange: (
                e: React.ChangeEvent<
                  HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
                >,
              ) => setValues({ ...values, [field.name]: e.target.value }),
            };
            return (
              <div key={field.name} className="min-w-0">
                {field.type === "select" ? (
                  <SelectField
                    {...common}
                    options={field.options ?? []}
                    placeholder="Choose…"
                  />
                ) : field.type === "textarea" ? (
                  <TextAreaField {...common} maxLength={field.maxLength} />
                ) : (
                  <TextField
                    {...common}
                    type={field.type ?? "text"}
                    min={field.min}
                    max={field.max}
                    step={field.step}
                    maxLength={field.maxLength}
                  />
                )}
              </div>
            );
          })}
        </div>
        {children}
        {Object.entries(errors)
          .filter(([key]) => !fields.some((f) => f.name === key))
          .map(([key, error]) => (
            <Alert key={key} tone="error">
              {error}
            </Alert>
          ))}
        <Button type="submit" loading={busy || pending}>
          {submitLabel}
        </Button>
      </fieldset>
    </form>
  );
}
