/**
 * Full page load. Use it ONLY right after the login cookies changed (login,
 * logout, session renewed or ended, account deactivated): the header and every
 * server component must start fresh with the new session. Everywhere else use
 * <Link> or useRouter().push().
 */
export function hardNavigate(path: string, { replace = false } = {}) {
  if (replace) window.location.replace(path);
  else window.location.assign(path);
}
