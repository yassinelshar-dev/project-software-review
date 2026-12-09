import { ApiError } from "./error";
import { apiPath } from "./path";
import type { ApiErrorBody } from "./types";
import { hardNavigate } from "@/lib/navigation";

type Query = Parameters<typeof apiPath>[1];

export interface ApiFetchInit extends Omit<RequestInit, "body"> {
  /** Plain objects and arrays are sent as JSON; FormData, Blob and strings as they are. */
  body?: unknown;
  /** Added as a query string; empty values are left out. */
  query?: Query;
  /** Return the raw Response (for files). Errors are still thrown as ApiError. */
  raw?: boolean;
  /**
   * When the session has ended (refresh failed), send the user to the login
   * page and back here afterwards (ACC-06, ACC-10). Default true. Set false
   * where being logged out is normal, e.g. "who am I" checks on public pages.
   */
  redirectOnSessionEnd?: boolean;
}

/** Auth calls that must never trigger a refresh-and-retry. */
const NO_REFRESH = ["/api/auth/login", "/api/auth/refresh", "/api/auth/logout", "/api/auth/register"];

let refreshing: Promise<boolean> | null = null;

/** One refresh at a time, however many requests got 401 together. */
export function refreshSession(): Promise<boolean> {
  refreshing ??= fetch("/api/auth/refresh", { method: "POST", credentials: "include" })
    .then((r) => r.ok)
    .catch(() => false)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

/**
 * The one way to call the backend from Client Components (team contract):
 *
 *   const hotels = await apiFetch<Paginated<Hotel>>("/hotels/search", { query: { city, page } });
 *   await apiFetch("/flight-bookings/hold", { method: "POST", body: dto });
 *
 * - Paths may be written with or without "/api" ("/auth/me" == "/api/auth/me").
 * - Cookies are sent automatically; tokens never touch JavaScript (ACC-19).
 * - The 15-minute access token is renewed transparently once, then the request is retried.
 * - Every non-2xx response throws ApiError with the backend's code, message and field details.
 *
 * In Server Components use serverFetch from "@/lib/api/server" instead.
 */
export async function apiFetch<T = unknown>(path: string, init: ApiFetchInit = {}): Promise<T> {
  if (typeof window === "undefined") {
    throw new Error(
      `apiFetch("${path}") was called on the server. Use serverFetch from "@/lib/api/server" in Server Components.`,
    );
  }
  const { body, query, raw, redirectOnSessionEnd = true, headers, ...rest } = init;
  const url = apiPath(path, query);
  const h = new Headers(headers);
  h.set("Accept", "application/json");
  let payload: BodyInit | undefined;
  if (body !== undefined && body !== null) {
    if (
      typeof body === "string" ||
      body instanceof FormData ||
      body instanceof Blob ||
      body instanceof URLSearchParams ||
      body instanceof ArrayBuffer
    ) {
      payload = body as BodyInit;
    } else {
      h.set("Content-Type", "application/json");
      payload = JSON.stringify(body);
    }
  }

  const send = () =>
    fetch(url, { ...rest, headers: h, body: payload, credentials: "include", cache: "no-store" });

  let res: Response;
  try {
    res = await send();
    if (res.status === 401 && !NO_REFRESH.some((p) => url.startsWith(p))) {
      const code = await peekCode(res);
      if (code === "AUTH_REQUIRED" && (await refreshSession())) res = await send();
    }
  } catch {
    throw new ApiError(0, null);
  }

  if (!res.ok) {
    const err = new ApiError(res.status, await readErrorBody(res));
    if (err.status === 401 && redirectOnSessionEnd && !NO_REFRESH.some((p) => url.startsWith(p))) {
      goToLogin("expired");
    } else if (err.code === "PASSWORD_CHANGE_REQUIRED") {
      hardNavigate("/change-password");
    }
    throw err;
  }

  if (raw) return res as T;
  if (res.status === 204) return undefined as T;
  const type = res.headers.get("content-type") ?? "";
  if (type.includes("application/json")) return (await res.json()) as T;
  return (await res.text()) as T;
}

/** Sends the user to /login and back to the current page afterwards (ACC-10). */
export function goToLogin(reason?: "expired" | "required") {
  const here = window.location.pathname + window.location.search;
  const qs = new URLSearchParams({ returnTo: here });
  if (reason) qs.set("reason", reason);
  hardNavigate(`/login?${qs.toString()}`);
}

async function peekCode(res: Response): Promise<string | undefined> {
  try {
    return ((await res.clone().json()) as Partial<ApiErrorBody>).code;
  } catch {
    return undefined;
  }
}

async function readErrorBody(res: Response): Promise<Partial<ApiErrorBody> | null> {
  try {
    return (await res.json()) as Partial<ApiErrorBody>;
  } catch {
    return null;
  }
}
