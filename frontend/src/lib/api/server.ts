import "server-only";
import { cookies, headers as requestHeaders } from "next/headers";
import { redirect } from "next/navigation";
import { ApiError } from "./error";
import { apiPath } from "./path";
import type { ApiErrorBody } from "./types";

const API_URL = (process.env.API_URL ?? "http://localhost:3000").replace(/\/$/, "");

type Query = Parameters<typeof apiPath>[1];

export interface ServerFetchInit extends Omit<RequestInit, "body"> {
  body?: unknown;
  query?: Query;
  /**
   * Send the visitor's login cookies (default true). Set false for public data
   * that is the same for everyone, so the page can be static or ISR:
   *   serverFetch("/posts/123", { auth: false, next: { revalidate: 60 } })
   */
  auth?: boolean;
  /**
   * What to do when the session is missing/expired (401) or a forced password
   * change is pending (403 PASSWORD_CHANGE_REQUIRED). Default "redirect":
   * renew the session / go to the login page, or to /change-password, and come
   * back afterwards. "throw" gives you the ApiError instead.
   */
  onAuthError?: "redirect" | "throw";
}

/**
 * Calls the backend from Server Components, route handlers and server actions
 * (team contract). Same errors as apiFetch (ApiError). Not cached unless you
 * pass `next: { revalidate }` or `cache: "force-cache"` together with auth: false.
 *
 *   const me = await serverFetch<User>("/auth/me");
 *
 * Reading cookies makes the page dynamic (rendered per request), which is what
 * logged-in pages need. Public SEO pages should pass { auth: false }.
 */
export async function serverFetch<T = unknown>(path: string, init: ServerFetchInit = {}): Promise<T> {
  const { body, query, auth = true, onAuthError = "redirect", headers, ...rest } = init;
  const h = new Headers(headers);
  h.set("Accept", "application/json");
  if (auth) {
    const cookieHeader = (await cookies()).toString();
    if (cookieHeader) h.set("Cookie", cookieHeader);
  }
  let payload: BodyInit | undefined;
  if (body !== undefined && body !== null) {
    if (typeof body === "string" || body instanceof FormData) payload = body;
    else {
      h.set("Content-Type", "application/json");
      payload = JSON.stringify(body);
    }
  }
  const usesCache = rest.cache !== undefined || rest.next !== undefined;
  let res: Response;
  try {
    res = await fetch(`${API_URL}${apiPath(path, query)}`, {
      ...rest,
      headers: h,
      body: payload,
      ...(usesCache ? {} : { cache: "no-store" as const }),
    });
  } catch {
    throw new ApiError(0, null);
  }
  if (!res.ok) {
    let errBody: Partial<ApiErrorBody> | null = null;
    try {
      errBody = (await res.json()) as Partial<ApiErrorBody>;
    } catch {
      /* not JSON */
    }
    const err = new ApiError(res.status, errBody);
    if (auth && onAuthError === "redirect") {
      if (err.code === "PASSWORD_CHANGE_REQUIRED") redirect("/change-password");
      if (err.status === 401) {
        const here = (await requestHeaders()).get("x-pathname") ?? "/";
        redirect(`/session/refresh?returnTo=${encodeURIComponent(here)}`);
      }
    }
    throw err;
  }
  if (res.status === 204) return undefined as T;
  const type = res.headers.get("content-type") ?? "";
  if (type.includes("application/json")) return (await res.json()) as T;
  return (await res.text()) as T;
}
