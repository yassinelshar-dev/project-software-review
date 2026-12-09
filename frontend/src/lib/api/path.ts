/**
 * Accepts "/auth/me", "auth/me" or "/api/auth/me" and returns "/api/auth/me".
 * Plain objects passed as `query` become a query string; undefined, null and
 * empty values are left out, arrays repeat the key.
 */
export function apiPath(
  path: string,
  query?: Record<string, string | number | boolean | null | undefined | (string | number)[]>,
): string {
  let p = path.startsWith("/") ? path : `/${path}`;
  if (!p.startsWith("/api/")) p = `/api${p}`;
  if (!query) return p;
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined || v === null || v === "") continue;
    if (Array.isArray(v)) v.forEach((x) => qs.append(k, String(x)));
    else qs.append(k, String(v));
  }
  const s = qs.toString();
  if (!s) return p;
  return `${p}${p.includes("?") ? "&" : "?"}${s}`;
}
