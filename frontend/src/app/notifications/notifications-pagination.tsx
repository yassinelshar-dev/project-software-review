"use client";

import { Pagination } from "@/components/ui";
import type { PaginationMeta } from "@/lib/api/types";
import { routes } from "@/lib/routes";

/** Page links for the notifications list (GEN-05). Functions can't cross from the server page, so the links are built here. */
export function NotificationsPagination({ meta, unreadOnly }: { meta: PaginationMeta; unreadOnly: boolean }) {
  return (
    <Pagination
      meta={meta}
      hrefFor={(p) => `${routes.notifications}?${new URLSearchParams({ ...(unreadOnly ? { filter: "unread" } : {}), page: String(p) })}`}
    />
  );
}
