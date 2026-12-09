"use client";

import { Pagination } from "@/components/ui";
import type { PaginationMeta } from "@/lib/api/types";
import { authorPageHref } from "@/lib/blog/queries";

/**
 * Independent pagination wrapper for the Author page (BLG-12, GEN-05).
 * Server Components cannot pass `hrefFor` functions to <Pagination>, and the
 * author page uses separate `postsPage` and `itinerariesPage` query parameters.
 */
export function AuthorPagination({
  authorId,
  meta,
  section,
  postsPage,
  itinerariesPage,
}: {
  authorId: string;
  meta: PaginationMeta;
  section: "posts" | "itineraries";
  postsPage: number;
  itinerariesPage: number;
}) {
  return (
    <Pagination
      meta={meta}
      hrefFor={(nextPage) =>
        authorPageHref(authorId, {
          postsPage: section === "posts" ? nextPage : postsPage,
          itinerariesPage: section === "itineraries" ? nextPage : itinerariesPage,
        })
      }
    />
  );
}
