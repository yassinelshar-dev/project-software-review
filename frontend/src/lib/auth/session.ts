import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ApiError } from "../api/error";
import { serverFetch } from "../api/server";
import type { User, UserRole } from "../api/types";
import { homeFor, routes } from "../routes";

/**
 * The logged-in user for this request, or null for a guest (or an expired
 * access token). Fetched once per request however many components ask.
 */
export const getCurrentUser = cache(async (): Promise<User | null> => {
  try {
    return await serverFetch<User>("/auth/me", { onAuthError: "throw" });
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) return null;
    throw e;
  }
});

/** The page being rendered (path + query), set by proxy.ts. */
async function currentPath(): Promise<string> {
  return (await headers()).get("x-pathname") ?? "/";
}

/**
 * Use at the top of a protected layout or page:
 *   const user = await requireUser();
 * No valid access token: the browser first tries to renew the session, then
 * falls back to the login page and returns here afterwards (ACC-06, ACC-10).
 * A pending forced password change (ACC-07a, ACC-13) is completed first.
 */
export async function requireUser(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) {
    redirect(`/session/refresh?returnTo=${encodeURIComponent(await currentPath())}`);
  }
  if (user.mustChangePassword && !(await currentPath()).startsWith(routes.changePassword)) {
    redirect(routes.changePassword);
  }
  return user;
}

/**
 * Like requireUser, and the role must be one of `roles`; otherwise the user is
 * sent to /forbidden. The backend checks roles again on every request, so this
 * only decides what the user sees.
 *   const admin = await requireRole(UserRole.ADMIN);
 */
export async function requireRole(...roles: UserRole[]): Promise<User> {
  const user = await requireUser();
  if (!roles.includes(user.role)) redirect("/forbidden");
  return user;
}

/** For guest-only pages (login, register): logged-in users go to their home. */
export async function redirectIfLoggedIn(): Promise<void> {
  // If the backend can't be reached, still show the form: submitting it then
  // explains the problem, instead of the whole page failing.
  const user = await getCurrentUser().catch(() => null);
  if (user) redirect(user.mustChangePassword ? routes.changePassword : homeFor(user.role));
}
