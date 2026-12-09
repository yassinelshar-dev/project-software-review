"use client";

import Link from "next/link";
import type { PaginationMeta } from "@/lib/api/types";
import { cn } from "@/lib/cn";

/**
 * GEN-05 pagination (10 per page, from the backend's `meta`). Team contract:
 *   <Pagination meta={data.meta} onPage={setPage} />                        client state
 *   <Pagination meta={data.meta} basePath="/hotels" query={{ city }} />     links, from a SERVER page
 *   <Pagination meta={data.meta} hrefFor={(p) => `?page=${p}`} />           links, from a CLIENT component only
 * Links keep SEO and the back button. A Server Component can't pass hrefFor
 * (functions can't cross to a client component: the page returns a 500), so
 * server pages use basePath + query, which adds `page` itself.
 */
export function Pagination({
  meta,
  onPage,
  hrefFor: hrefForProp,
  basePath,
  query,
  className,
}: {
  meta: PaginationMeta;
  onPage?: (page: number) => void;
  /** Client components only. */
  hrefFor?: (page: number) => string;
  /** Server pages: the list's path, e.g. "/notifications". */
  basePath?: string;
  /** Server pages: the other search params to keep (filters). Empty values are dropped. */
  query?: Record<string, string | number | boolean | null | undefined>;
  className?: string;
}) {
  if (!meta || meta.totalPages <= 1) return null;
  const hrefFor =
    hrefForProp ??
    (basePath !== undefined
      ? (p: number) => {
          const params = new URLSearchParams();
          for (const [k, v] of Object.entries(query ?? {})) {
            if (v !== undefined && v !== null && v !== "" && k !== "page") params.set(k, String(v));
          }
          params.set("page", String(p));
          return `${basePath}?${params.toString()}`;
        }
      : undefined);
  const { page, totalPages, totalItems, pageSize } = meta;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, totalItems);

  return (
    <nav aria-label="Pagination" className={cn("mt-6 flex flex-col items-center justify-between gap-3 sm:flex-row", className)}>
      <p className="text-sm text-ink-500">
        Showing <span className="font-medium text-ink-700">{from}</span>–<span className="font-medium text-ink-700">{to}</span> of{" "}
        <span className="font-medium text-ink-700">{totalItems}</span>
      </p>
      <ul className="flex items-center gap-1">
        <li>
          <PageItem page={page - 1} disabled={page <= 1} onPage={onPage} hrefFor={hrefFor} label="Previous page">
            ‹ Prev
          </PageItem>
        </li>
        {pagesToShow(page, totalPages).map((p, i) =>
          p === null ? (
            <li key={`gap-${i}`} className="px-2 text-ink-400" aria-hidden>
              …
            </li>
          ) : (
            <li key={p}>
              <PageItem page={p} current={p === page} onPage={onPage} hrefFor={hrefFor} label={`Page ${p}`}>
                {p}
              </PageItem>
            </li>
          ),
        )}
        <li>
          <PageItem page={page + 1} disabled={page >= totalPages} onPage={onPage} hrefFor={hrefFor} label="Next page">
            Next ›
          </PageItem>
        </li>
      </ul>
    </nav>
  );
}

function PageItem({
  page,
  current,
  disabled,
  onPage,
  hrefFor,
  label,
  children,
}: {
  page: number;
  current?: boolean;
  disabled?: boolean;
  onPage?: (page: number) => void;
  hrefFor?: (page: number) => string;
  label: string;
  children: React.ReactNode;
}) {
  const cls = cn(
    "inline-flex h-9 min-w-9 items-center justify-center rounded-lg px-3 text-sm font-semibold tabular-nums transition-[background-color,color,transform] duration-200 ease-out active:scale-95",
    current ? "animate-pop bg-brand-600 text-white shadow-sm" : "text-ink-700 hover:-translate-y-px hover:bg-brand-50 hover:text-brand-700",
    disabled && "pointer-events-none opacity-40",
  );
  if (hrefFor && !disabled) {
    return (
      <Link href={hrefFor(page)} aria-label={label} aria-current={current ? "page" : undefined} className={cls}>
        {children}
      </Link>
    );
  }
  return (
    <button
      type="button"
      aria-label={label}
      aria-current={current ? "page" : undefined}
      disabled={disabled}
      onClick={() => onPage?.(page)}
      className={cls}
    >
      {children}
    </button>
  );
}

/** 1 … 4 5 6 … 20 */
function pagesToShow(page: number, total: number): (number | null)[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const set = new Set([1, total, page - 1, page, page + 1]);
  const pages = [...set].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
  const out: (number | null)[] = [];
  pages.forEach((p, i) => {
    if (i > 0 && p - pages[i - 1] > 1) out.push(null);
    out.push(p);
  });
  return out;
}
