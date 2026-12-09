"use client";

/**
 * <NotificationBell /> (no inputs), shown in the header for logged-in users (GEN-01, Mohamed Hashad).
 * Unread count from GET /api/notifications?unreadOnly=true, the latest 5 in a dropdown,
 * mark one read on click, mark all read.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch } from "@/lib/api/client";
import type { Paginated } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/format";
import {
  type AppNotification,
  NOTIFICATIONS_CHANGED,
  announceNotificationsChanged,
  notificationHref,
} from "@/lib/notifications";
import { routes } from "@/lib/routes";

// shortcut: polls every minute for new notifications; switch to server push if the team adds websockets.
const REFRESH_MS = 60_000;

export function NotificationBell() {
  const router = useRouter();
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AppNotification[] | null>(null);
  const [failed, setFailed] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  // Background refresh: never send the user to the login page from here.
  const refreshCount = useCallback(async () => {
    try {
      const res = await apiFetch<Paginated<AppNotification>>("/notifications", {
        query: { unreadOnly: true },
        redirectOnSessionEnd: false,
      });
      setUnread(res.meta.totalItems);
    } catch {
      /* keep the last known count */
    }
  }, []);

  const loadLatest = useCallback(async () => {
    setFailed(false);
    try {
      const res = await apiFetch<Paginated<AppNotification>>("/notifications", { query: { page: 1 } });
      setItems(res.items.slice(0, 5));
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    // The first count is a browser-side fetch, so it runs after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refreshCount();
    const timer = window.setInterval(() => void refreshCount(), REFRESH_MS);
    const onChange = () => void refreshCount();
    window.addEventListener("focus", onChange);
    window.addEventListener(NOTIFICATIONS_CHANGED, onChange);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onChange);
      window.removeEventListener(NOTIFICATIONS_CHANGED, onChange);
    };
  }, [refreshCount]);

  // Close on outside click or Escape.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function toggle() {
    const next = !open;
    setOpen(next);
    if (next) void loadLatest();
  }

  async function openItem(n: AppNotification) {
    setOpen(false);
    if (!n.readAt) {
      try {
        await apiFetch(`/notifications/${n._id}/read`, { method: "PATCH" });
        setUnread((c) => Math.max(0, c - 1));
        announceNotificationsChanged();
      } catch {
        /* still open the target */
      }
    }
    router.push(notificationHref(n) ?? routes.notifications);
  }

  async function markAllRead() {
    try {
      await apiFetch("/notifications/read-all", { method: "PATCH" });
      setUnread(0);
      const now = new Date().toISOString();
      setItems((list) => list?.map((n) => ({ ...n, readAt: n.readAt ?? now })) ?? list);
      announceNotificationsChanged();
    } catch {
      setFailed(true);
    }
  }

  const label = unread > 0 ? `Notifications, ${unread} unread` : "Notifications";

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={toggle}
        aria-label={label}
        aria-haspopup="true"
        aria-expanded={open}
        className="relative grid h-9 w-9 place-items-center rounded-lg text-ink-700 hover:bg-page"
      >
        <span aria-hidden>🔔</span>
        {unread > 0 && (
          <span
            aria-hidden
            className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-danger-600 px-1 text-[11px] font-semibold text-white"
          >
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Latest notifications"
          // Phones: full width under the header (the bell is not at the screen edge there); wider screens: under the bell.
          className="fixed inset-x-4 top-16 z-30 overflow-hidden rounded-xl border border-line bg-surface shadow-lg sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-[22rem]"
        >
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="text-sm font-semibold text-ink-900">Notifications</p>
            <button
              type="button"
              onClick={() => void markAllRead()}
              disabled={unread === 0}
              className="text-xs font-medium text-brand-700 hover:underline disabled:cursor-not-allowed disabled:text-ink-500 disabled:no-underline"
            >
              Mark all read
            </button>
          </div>

          {items === null && !failed && <p className="px-4 py-6 text-center text-sm text-ink-500">Loading…</p>}
          {failed && (
            <p role="alert" className="px-4 py-6 text-center text-sm text-danger-700">
              Couldn&apos;t load notifications. Please try again.
            </p>
          )}
          {items?.length === 0 && <p className="px-4 py-6 text-center text-sm text-ink-500">You have no notifications yet.</p>}
          {items && items.length > 0 && (
            <ul className="max-h-80 divide-y divide-line overflow-y-auto">
              {items.map((n) => (
                <li key={n._id}>
                  <button
                    type="button"
                    onClick={() => void openItem(n)}
                    className={cn("block w-full px-4 py-3 text-left hover:bg-page", !n.readAt && "bg-brand-50")}
                  >
                    <span className="flex items-start gap-2">
                      {!n.readAt && <span aria-label="Unread" className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-600" />}
                      <span className="min-w-0">
                        <span className="block text-sm font-medium text-ink-900">{n.title}</span>
                        <span className="line-clamp-2 block text-sm text-ink-700">{n.message}</span>
                        <span className="mt-1 block text-xs text-ink-500">{formatDateTime(n.createdAt)}</span>
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          <Link
            href={routes.notifications}
            onClick={() => setOpen(false)}
            className="block border-t border-line px-4 py-3 text-center text-sm font-medium text-brand-700 hover:bg-page"
          >
            View all notifications
          </Link>
        </div>
      )}
    </div>
  );
}
