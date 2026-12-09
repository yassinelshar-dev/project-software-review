"use client";

import { useRef, useState } from "react";
import { Alert, Button } from "@/components/ui";
import { apiFetch } from "@/lib/api/client";
import { ApiError, errorMessage } from "@/lib/api/error";
import type { FieldErrors, ManagedAirline } from "@/lib/airline-moderator";

/** Independent per-form mutation + authoritative read. A failed read retries only the read. */
export function useAirlineSave(id: string, label: string, onSaved: (airline: ManagedAirline) => void) {
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [needsRefresh, setNeedsRefresh] = useState(false);

  async function readSaved() {
    const airline = await apiFetch<ManagedAirline>("/airlines/mine");
    if (airline._id !== id) throw new ApiError(403, { message: "Your airline assignment changed. Reload this page before editing." });
    onSaved(airline);
    setNeedsRefresh(false);
    setSuccess(`${label} saved. Latest saved values loaded.`);
  }

  async function save(path: string, method: "PATCH" | "PUT", body: unknown, validation: FieldErrors) {
    if (busy.current || needsRefresh) return;
    setErrors(validation);
    setError(null);
    setSuccess(null);
    if (Object.keys(validation).length) {
      setError("Check the highlighted fields.");
      return;
    }
    busy.current = true;
    setPending(true);
    let written = false;
    try {
      await apiFetch(path, { method, body });
      written = true;
      setNeedsRefresh(true);
      await readSaved();
    } catch (e) {
      if (!written && e instanceof ApiError) setErrors(e.fieldErrors);
      setError(written ? `The save succeeded, but saved values could not be reloaded. ${errorMessage(e)}` : errorMessage(e));
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  async function retry() {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError(null);
    try { await readSaved(); }
    catch (e) { setError(`Saved values could not be reloaded. ${errorMessage(e)}`); }
    finally { busy.current = false; setPending(false); }
  }

  return { save, retry, pending, errors, error, success, needsRefresh, locked: pending || needsRefresh };
}

export function SaveFeedback({ state }: { state: ReturnType<typeof useAirlineSave> }) {
  return <>
    {state.error && <Alert tone="error">{state.error}</Alert>}
    {state.success && <Alert tone="success">{state.success}</Alert>}
    {state.needsRefresh && <Button type="button" variant="secondary" loading={state.pending} onClick={() => void state.retry()}>Reload saved values</Button>}
  </>;
}
