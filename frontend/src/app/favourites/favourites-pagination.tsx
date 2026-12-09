"use client";

import { Pagination } from "@/components/ui";
import type { PaginationMeta } from "@/lib/api/types";
import type { FavouriteType } from "@/lib/favourites/types";
import { favouritesHref } from "@/lib/favourites/href";

/**
 * Link-based pagination for the favourites page (GEN-05). <Pagination> is a
 * Client Component, so a Server Component cannot pass it an hrefFor function;
 * this small client wrapper builds the links from plain props instead.
 */
export function FavouritesPagination({ meta, type }: { meta: PaginationMeta; type?: FavouriteType }) {
  return <Pagination meta={meta} hrefFor={(p) => favouritesHref(p, type)} />;
}
