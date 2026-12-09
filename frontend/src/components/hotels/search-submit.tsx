"use client";

import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui";

/** GEN-16: the only interactive part of the server-rendered GET search form. */
export function SearchSubmit({ submitting = false }: { submitting?: boolean }) {
  const { pending } = useFormStatus();
  const busy = pending || submitting;
  return <Button type="submit" loading={busy}>{busy ? "Searching hotels..." : "Search hotels"}</Button>;
}
