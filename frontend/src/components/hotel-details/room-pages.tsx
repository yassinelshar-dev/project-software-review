"use client";
import { Pagination } from "@/components/ui";
import type { PaginationMeta } from "@/lib/api/types";

/** GEN-05: shared pagination with an independent roomPage parameter; no callbacks cross the server boundary. */
export function RoomPages({ meta, base, query }: { meta: PaginationMeta; base: string; query: Record<string, string | number> }) {
  return <Pagination meta={meta} hrefFor={(roomPage) => `${base}?${new URLSearchParams(Object.entries({ ...query, roomPage }).map(([key, value]) => [key, String(value)]))}`} />;
}
