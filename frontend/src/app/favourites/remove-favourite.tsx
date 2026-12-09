"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, useConfirm, useToast } from "@/components/ui";
import { apiFetch } from "@/lib/api/client";
import { ApiError } from "@/lib/api/error";
import type { FavouriteType } from "@/lib/favourites/types";

/** Removes one favourite after a confirmation (GEN-03), then reloads the list. */
export function RemoveFavourite({ type, targetId, name }: { type: FavouriteType; targetId: string; name: string }) {
  const router = useRouter();
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [busy, setBusy] = useState(false);

  const remove = async () => {
    const ok = await confirm({
      title: "Remove from favourites?",
      description: `"${name}" will be removed from your favourites.`,
      confirmLabel: "Remove",
      tone: "danger",
    });
    if (!ok) return;
    setBusy(true);
    try {
      await apiFetch(`/favourites/${type}/${targetId}`, { method: "DELETE" });
      toast.success("Removed from favourites");
      router.refresh();
    } catch (e) {
      // Already gone (e.g. removed in another tab): just refresh the list.
      if (e instanceof ApiError && e.status === 404) router.refresh();
      else toast.error(e instanceof ApiError ? e.message : "Could not remove it");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button variant="ghost" size="sm" onClick={remove} loading={busy}>
        Remove
      </Button>
      {dialog}
    </>
  );
}
