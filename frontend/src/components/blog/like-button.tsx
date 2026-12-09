"use client";

import { useEffect, useRef, useState } from "react";
import { Button, useToast } from "@/components/ui";
import { apiFetch, goToLogin } from "@/lib/api/client";
import { errorMessage } from "@/lib/api/error";
import { UserRole } from "@/lib/api/types";
import { revalidateBlogPaths } from "@/lib/blog/actions";
import type { LikeState } from "@/lib/blog/types";
import { useAuth } from "@/lib/auth/auth-context";
import { cn } from "@/lib/cn";

/**
 * Interactive Like / Unlike button (BLG-06).
 *
 * Backend contract:
 * - GET /api/posts/:id is public (ISR-cached), so it has no per-user `liked` flag.
 *   For a logged-in traveller, GET /api/posts/:id/like returns { liked, likeCount }
 *   so the button shows the right state on load, after a refresh, and when switching accounts.
 * - POST /api/posts/:id/like and DELETE /api/posts/:id/like are both idempotent and return
 *   { liked, likeCount }.
 * - Never calls GET /api/posts/:id/like for guests or non-USER roles, and never stores
 *   liked state in localStorage/sessionStorage.
 */
export function LikeButton({
  postId,
  initialCount,
}: {
  postId: string;
  initialCount: number;
}) {
  const { user, status } = useAuth();
  const toast = useToast();

  const userId = user?.id ?? null;
  const canInteract = status === "authenticated" && user?.role === UserRole.USER;
  const isGuest = status === "guest";
  const isNonUserRole = status === "authenticated" && user?.role !== UserRole.USER;

  // Scope client-side state to (postId, userId) so switching accounts or logging
  // out immediately clears any prior user's liked state without cascading effects.
  const scopeKey = `${postId}:${userId ?? "guest"}`;
  const [scopedState, setScopedState] = useState<{
    key: string;
    liked: boolean | null;
    likeCount: number;
    loaded: boolean;
  }>({
    key: scopeKey,
    liked: null,
    likeCount: initialCount,
    loaded: false,
  });
  const [busy, setBusy] = useState(false);

  // Synchronous guards against rapid double-clicks and out-of-order responses.
  const busyRef = useRef(false);
  const seqRef = useRef(0);

  const isCurrentScope = scopedState.key === scopeKey;
  const liked = isCurrentScope ? scopedState.liked : null;
  const likeCount = isCurrentScope ? scopedState.likeCount : initialCount;
  const stateLoading = canInteract && (!isCurrentScope || !scopedState.loaded);

  // BLG-06: load this user's real like state (the ISR page can't include it).
  // Re-runs when the signed-in account changes; never called for guests.
  useEffect(() => {
    const seq = ++seqRef.current;
    if (!canInteract || !userId) return;

    let cancelled = false;
    // A public page: an expired session must not redirect just for viewing it.
    apiFetch<LikeState>(`/posts/${postId}/like`, { redirectOnSessionEnd: false })
      .then((state) => {
        if (cancelled || seq !== seqRef.current) return;
        setScopedState({
          key: scopeKey,
          liked: state.liked,
          likeCount: state.likeCount,
          loaded: true,
        });
      })
      .catch(() => {
        if (cancelled || seq !== seqRef.current) return;
        // Keep unknown state; clicking Like still works idempotently via POST.
        setScopedState((prev) => ({
          key: scopeKey,
          liked: prev.key === scopeKey ? prev.liked : null,
          likeCount: prev.key === scopeKey ? prev.likeCount : initialCount,
          loaded: true,
        }));
      });

    return () => {
      cancelled = true;
    };
  }, [canInteract, userId, postId, scopeKey, initialCount]);

  async function toggleLike() {
    if (busyRef.current || status === "loading" || stateLoading) return;

    if (isGuest) {
      goToLogin("required");
      return;
    }
    if (!canInteract) return;

    const method = liked === true ? "DELETE" : "POST";
    const previousCount = likeCount;
    const seq = ++seqRef.current;

    busyRef.current = true;
    setBusy(true);
    try {
      const result = await apiFetch<LikeState>(`/posts/${postId}/like`, { method });
      if (seq !== seqRef.current) return;

      setScopedState({
        key: scopeKey,
        liked: result.liked,
        likeCount: result.likeCount,
        loaded: true,
      });
      void revalidateBlogPaths(postId, "post");

      if (method === "POST" && liked === null && result.likeCount === previousCount) {
        toast.info("You already liked this post. Click again to remove your like.");
      }
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  const label = liked === true ? "Liked" : "Like";

  if (isNonUserRole) {
    return (
      <span
        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-page px-3 text-sm font-medium text-ink-700"
        aria-label={`${likeCount} ${likeCount === 1 ? "like" : "likes"}`}
      >
        <span aria-hidden>♥</span>
        <span>{likeCount}</span>
      </span>
    );
  }

  return (
    <Button
      variant={liked === true ? "primary" : "secondary"}
      size="sm"
      loading={busy}
      disabled={status === "loading" || stateLoading}
      aria-pressed={liked === null ? undefined : liked}
      aria-label={`${label} post (${likeCount} ${likeCount === 1 ? "like" : "likes"})`}
      onClick={() => void toggleLike()}
      className={cn(liked === true && "bg-brand-600 text-white")}
    >
      <span aria-hidden>{liked === true ? "♥" : "♡"}</span>
      <span>{label}</span>
      <span
        className={cn(
          "rounded-full px-1.5 py-0.5 text-xs",
          liked === true ? "bg-brand-700 text-white" : "bg-page text-ink-700",
        )}
      >
        {likeCount}
      </span>
    </Button>
  );
}
