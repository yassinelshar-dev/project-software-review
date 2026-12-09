import { routes } from "@/lib/routes";
import type { FavouriteType } from "./types";

/** /favourites with the type filter and page in the query string (page 1 and "all" are left out). */
export function favouritesHref(page: number, type?: FavouriteType): string {
  const q = new URLSearchParams();
  if (type) q.set("type", type);
  if (page > 1) q.set("page", String(page));
  const s = q.toString();
  return s ? `${routes.favourites}?${s}` : routes.favourites;
}
