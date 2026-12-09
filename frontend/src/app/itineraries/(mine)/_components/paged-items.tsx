"use client";
import { useState, type ReactNode } from "react";
import { EmptyState, Pagination } from "@/components/ui";

// GEN-05: nested arrays arrive with the detail response; paginate locally, ten rows per page.
export function PagedItems<T>({
  items,
  children,
  empty,
}: {
  items: T[];
  children: (item: T) => ReactNode;
  empty: string;
}) {
  const [selected, setSelected] = useState(1);
  const totalPages = Math.max(1, Math.ceil(items.length / 10));
  const page = Math.min(selected, totalPages);
  if (!items.length) return <EmptyState title={empty} />;
  return (
    <div className="space-y-4">
      {items.slice((page - 1) * 10, page * 10).map(children)}
      <Pagination
        meta={{ page, pageSize: 10, totalItems: items.length, totalPages }}
        onPage={setSelected}
      />
    </div>
  );
}
