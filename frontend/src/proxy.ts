import { NextResponse, type NextRequest } from "next/server";
import { needsLogin } from "@/lib/routes";

/**
 * Runs before every page request.
 *  1. Passes the requested path to the server components (x-pathname), so a
 *     protected layout can send the user back here after logging in (ACC-10).
 *  2. A protected page without the access-token cookie goes to
 *     /session/refresh first: it renews a still-valid session (the 15-minute
 *     access token expired) or else continues to the login page (ACC-06).
 * This is only a quick cookie check. Roles are checked by requireRole() in
 * the layouts, and the backend checks everything again on every API call.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const path = pathname + search;

  if (needsLogin(pathname) && !request.cookies.has("access_token")) {
    const url = request.nextUrl.clone();
    url.pathname = "/session/refresh";
    url.search = `?returnTo=${encodeURIComponent(path)}`;
    return NextResponse.redirect(url);
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-pathname", path);
  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  // Pages only: not the API proxy, Next.js internals or static files.
  matcher: ["/((?!api/|_next/|favicon.ico|.*\\.[a-zA-Z0-9]+$).*)"],
};
