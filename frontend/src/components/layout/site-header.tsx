"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { NotificationBell } from "@/components/shared/notification-bell";
import { ButtonLink } from "@/components/ui";
import { useAuth } from "@/lib/auth/auth-context";
import { cn } from "@/lib/cn";
import { humanize } from "@/lib/format";
import { homeFor, routes } from "@/lib/routes";
import { accountMenuFor, navFor } from "./nav-links";

/** The header on every page: logo, menu for the role, bell, account menu (GEN-14). */
export function SiteHeader() {
  const { user, status, logout } = useAuth();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const links = navFor(user?.role ?? null);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-surface/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4 sm:px-6">
        <Link href={homeFor(user?.role)} className="flex items-center gap-2 font-semibold text-ink-900">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-600 text-white" aria-hidden>
            ✈
          </span>
          <span className="hidden sm:inline">TravelPlanner</span>
        </Link>

        <nav aria-label="Main" className="hidden flex-1 md:block">
          <ul className="flex items-center gap-1">
            {links.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  aria-current={isActive(l.href) ? "page" : undefined}
                  className={cn(
                    "rounded-lg px-3 py-2 text-sm font-medium",
                    isActive(l.href) ? "bg-brand-50 text-brand-700" : "text-ink-700 hover:bg-page",
                  )}
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="ml-auto flex items-center gap-2">
          {status === "loading" ? (
            <span className="h-8 w-24 animate-pulse rounded-lg bg-page" aria-hidden />
          ) : user ? (
            <>
              <NotificationBell />
              <AccountMenu name={user.name} role={user.role} onLogout={logout} />
            </>
          ) : (
            <>
              <ButtonLink href={routes.login()} variant="ghost" size="sm">
                Log in
              </ButtonLink>
              <ButtonLink href={routes.register} size="sm">
                Sign up
              </ButtonLink>
            </>
          )}
          <button
            type="button"
            className="rounded-lg p-2 text-ink-700 hover:bg-page md:hidden"
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((o) => !o)}
          >
            {mobileOpen ? "✕" : "☰"}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav aria-label="Main (mobile)" className="border-t border-line bg-surface md:hidden">
          <ul className="mx-auto max-w-6xl px-4 py-2">
            {links.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    "block rounded-lg px-3 py-2.5 text-sm font-medium",
                    isActive(l.href) ? "bg-brand-50 text-brand-700" : "text-ink-700",
                  )}
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </header>
  );
}

function AccountMenu({ name, role, onLogout }: { name: string; role: Parameters<typeof accountMenuFor>[0]; onLogout: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // Close after navigating.
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setOpen(false);
  }

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-page"
      >
        <span className="grid h-8 w-8 place-items-center rounded-full bg-brand-100 font-semibold text-brand-700" aria-hidden>
          {name.trim().charAt(0).toUpperCase()}
        </span>
        <span className="hidden max-w-32 truncate font-medium text-ink-900 sm:inline">{name}</span>
        <span className="text-ink-400" aria-hidden>
          ▾
        </span>
      </button>
      {open && (
        <div role="menu" className="absolute right-0 mt-2 w-56 overflow-hidden rounded-lg border border-line bg-surface py-1 shadow-lg">
          <p className="border-b border-line px-4 py-2 text-xs text-ink-500">
            Signed in as <span className="font-medium text-ink-700">{humanize(role)}</span>
          </p>
          {accountMenuFor(role).map((item) => (
            <Link key={item.href} href={item.href} role="menuitem" className="block px-4 py-2 text-sm text-ink-700 hover:bg-page">
              {item.label}
            </Link>
          ))}
          <button
            type="button"
            role="menuitem"
            onClick={onLogout}
            className="block w-full border-t border-line px-4 py-2 text-left text-sm text-danger-700 hover:bg-danger-50"
          >
            Log out
          </button>
        </div>
      )}
    </div>
  );
}
