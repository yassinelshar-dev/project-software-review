import type { Metadata } from "next";
import Link from "next/link";
import { Container, EmptyState, ErrorState, PageHeader } from "@/components/ui";
import { serverFetch } from "@/lib/api/server";
import type { Paginated } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import type { AppNotification } from "@/lib/notifications";
import { routes } from "@/lib/routes";
import { NotificationList } from "./notification-list";
import { NotificationsPagination } from "./notifications-pagination";

export const metadata: Metadata = { title: "Notifications", robots: { index: false } };

/**
 * GEN-01 (Mohamed Hashad): my notifications, newest first, 10 per page (GEN-05).
 * Dynamic SSR: the user's own data, read with their cookies on every request.
 */
export default async function NotificationsPage({ searchParams }: PageProps<"/notifications">) {
  const sp = await searchParams;
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const page = Math.max(1, Number(first(sp.page)) || 1);
  const unreadOnly = first(sp.filter) === "unread";

  let data: Paginated<AppNotification>;
  let unread: number;
  try {
    [data, unread] = await Promise.all([
      serverFetch<Paginated<AppNotification>>("/notifications", { query: { page, unreadOnly: unreadOnly || undefined } }),
      serverFetch<Paginated<AppNotification>>("/notifications", { query: { unreadOnly: true } }).then((r) => r.meta.totalItems),
    ]);
  } catch {
    return (
      <Container>
        <PageHeader title="Notifications" />
        <ErrorState message="We couldn't load your notifications. Please refresh the page." />
      </Container>
    );
  }

  const tab = (active: boolean) =>
    cn("rounded-lg px-3 py-1.5 text-sm font-medium", active ? "bg-brand-600 text-white" : "text-ink-700 hover:bg-page");

  return (
    <Container size="md">
      <PageHeader title="Notifications" description={unread > 0 ? `You have ${unread} unread.` : "You're all caught up."} />

      <nav aria-label="Filter notifications" className="mb-4 flex gap-2">
        <Link href={routes.notifications} className={tab(!unreadOnly)} aria-current={!unreadOnly ? "page" : undefined}>
          All
        </Link>
        <Link href={`${routes.notifications}?filter=unread`} className={tab(unreadOnly)} aria-current={unreadOnly ? "page" : undefined}>
          Unread{unread > 0 ? ` (${unread})` : ""}
        </Link>
      </nav>

      {data.items.length === 0 ? (
        <EmptyState
          title={unreadOnly ? "No unread notifications" : "No notifications yet"}
          description={
            unreadOnly
              ? "You've read everything."
              : "Booking confirmations, payment results, refunds and account messages will appear here."
          }
        />
      ) : (
        <>
          <NotificationList items={data.items} hasUnread={unread > 0} />
          <NotificationsPagination meta={data.meta} unreadOnly={unreadOnly} />
        </>
      )}
    </Container>
  );
}
