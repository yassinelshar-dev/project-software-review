"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Badge, Button, Card, useToast } from "@/components/ui";
import { apiFetch } from "@/lib/api/client";
import { errorMessage } from "@/lib/api/error";
import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/format";
import { type AppNotification, announceNotificationsChanged, notificationHref } from "@/lib/notifications";

/** Read actions for the notifications page (GEN-01). The list itself is rendered on the server. */
export function NotificationList({ items, hasUnread }: { items: AppNotification[]; hasUnread: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);

  async function markRead(id: string) {
    setBusy(id);
    try {
      await apiFetch(`/notifications/${id}/read`, { method: "PATCH" });
      announceNotificationsChanged();
      router.refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  async function markAllRead() {
    setBusy("all");
    try {
      const res = await apiFetch<{ updated: number }>("/notifications/read-all", { method: "PATCH" });
      toast.success(res.updated === 1 ? "1 notification marked as read." : `${res.updated} notifications marked as read.`);
      announceNotificationsChanged();
      router.refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <div className="mb-4 flex justify-end">
        <Button variant="secondary" size="sm" onClick={() => void markAllRead()} loading={busy === "all"} disabled={!hasUnread || busy !== null}>
          Mark all as read
        </Button>
      </div>
      <ul className="stagger space-y-3">
        {items.map((n) => {
          const href = notificationHref(n);
          return (
            <li key={n._id}>
              <Card className={cn("p-4", !n.readAt && "border-brand-200 bg-brand-50")}>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-semibold text-ink-900">{n.title}</h2>
                      {!n.readAt && <Badge tone="info">Unread</Badge>}
                    </div>
                    <p className="mt-1 text-sm text-ink-700">{n.message}</p>
                    <p className="mt-2 text-xs text-ink-500">{formatDateTime(n.createdAt)}</p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    {href && (
                      <Link href={href} className="text-sm font-medium text-brand-700 hover:underline">
                        View
                      </Link>
                    )}
                    {!n.readAt && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => void markRead(n._id)}
                        loading={busy === n._id}
                        disabled={busy !== null}
                      >
                        Mark as read
                      </Button>
                    )}
                  </div>
                </div>
              </Card>
            </li>
          );
        })}
      </ul>
    </>
  );
}
