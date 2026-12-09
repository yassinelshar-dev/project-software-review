"use client";

/**
 * <FavouriteButton type targetId /> (team contract, BON-02).
 * Owner: Youssef Khafagy. A heart that saves or removes a hotel or a public
 * itinerary. Guests are sent to log in and come back; admins and moderators
 * do not see it (favourites are for travellers).
 */
import { useEffect, useState } from "react";
import { useToast } from "@/components/ui";
import { apiFetch, goToLogin } from "@/lib/api/client";
import { ApiError } from "@/lib/api/error";
import { UserRole } from "@/lib/api/types";
import { useAuth } from "@/lib/auth/auth-context";
import { cn } from "@/lib/cn";

export interface FavouriteButtonProps {
  type: "hotel" | "itinerary";
  targetId: string;
}

export function FavouriteButton({ type, targetId }: FavouriteButtonProps) {
  const { user, status } = useAuth();
  const toast = useToast();
  const [saved, setSaved] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const isTraveller = user?.role === UserRole.USER;

  useEffect(() => {
    if (!isTraveller) return;
    let active = true;
    apiFetch<{ saved: boolean }>(`/favourites/${type}/${targetId}`, { redirectOnSessionEnd: false })
      .then((r) => active && setSaved(r.saved))
      .catch(() => active && setSaved(false));
    return () => {
      active = false;
    };
  }, [isTraveller, type, targetId]);

  if (status === "authenticated" && !isTraveller) return null;

  const toggle = async () => {
    if (status !== "authenticated") {
      goToLogin("required");
      return;
    }
    const next = !saved;
    setBusy(true);
    setSaved(next); // optimistic
    try {
      if (next) await apiFetch("/favourites", { method: "POST", body: { targetType: type, targetId } });
      else await apiFetch(`/favourites/${type}/${targetId}`, { method: "DELETE" });
      toast.success(next ? "Saved to favourites" : "Removed from favourites");
    } catch (e) {
      // Removing something already gone is fine; anything else is rolled back.
      if (!(e instanceof ApiError && !next && e.status === 404)) {
        setSaved(!next);
        toast.error(e instanceof ApiError ? e.message : "Could not update favourites");
      }
    } finally {
      setBusy(false);
    }
  };

  const label = saved ? "Remove from favourites" : "Save to favourites";
  return (
    <button
      type="button"
      onClick={toggle}
      disabled={busy || status === "loading" || (isTraveller && saved === null)}
      aria-pressed={!!saved}
      aria-label={label}
      title={label}
      className={cn(
        "grid h-9 w-9 place-items-center rounded-lg text-xl leading-none transition-colors hover:bg-brand-50 disabled:opacity-60",
        saved ? "text-danger-600" : "text-ink-500 hover:text-danger-600",
      )}
    >
      <span aria-hidden>{saved ? "♥" : "♡"}</span>
    </button>
  );
}
