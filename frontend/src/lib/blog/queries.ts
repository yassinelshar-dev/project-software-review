/** Parse a positive 1-based page number from Next.js searchParams. */
export function parsePageParam(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value;
  const parsed = Number.parseInt(raw ?? "1", 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 1;
}

/** Read a trimmed single string search parameter. */
export function parseStringParam(value: string | string[] | undefined): string {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw ? raw.trim() : "";
}

/** Build a URL for the author page preserving independent postsPage and itinerariesPage params. */
export function authorPageHref(
  authorId: string,
  params: { postsPage?: number; itinerariesPage?: number },
): string {
  const qs = new URLSearchParams();
  if (params.postsPage && params.postsPage > 1) qs.set("postsPage", String(params.postsPage));
  if (params.itinerariesPage && params.itinerariesPage > 1) {
    qs.set("itinerariesPage", String(params.itinerariesPage));
  }
  const query = qs.toString();
  return query ? `/authors/${authorId}?${query}` : `/authors/${authorId}`;
}
