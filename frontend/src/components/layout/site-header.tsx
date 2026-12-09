"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { NotificationBell } from "@/components/shared/notification-bell";
import { ButtonLink } from "@/components/ui";
import { useAuth } from "@/lib/auth/auth-context";
import { cn } from "@/lib/cn";
import { humanize } from "@/lib/format";
import { homeFor, routes } from "@/lib/routes";
import { accountMenuFor, navFor, type NavLink } from "./nav-links";

/** The header on every page: logo, menu for the role, bell, account menu (GEN-14). */
export function SiteHeader() {
  const { user, status, logout } = useAuth();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const links = navFor(user?.role ?? null);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
  const activeHref = links.find((l) => isActive(l.href))?.href ?? null;

  // Close the mobile menu after navigating.
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setMobileOpen(false);
  }

  return (
    <header className="header-scroll sticky top-0 z-40 border-b border-line bg-surface/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4 sm:px-6">
        <Link href={homeFor(user?.role)} className="group flex items-center gap-2.5 text-ink-900">
          <span
            className="grid h-9 w-9 place-items-center overflow-hidden rounded-lg bg-tarmac-900 text-signal-400 transition-transform duration-300 ease-out group-hover:-rotate-6"
            aria-hidden
          >
            <span className="inline-block transition-transform duration-500 ease-out group-hover:translate-x-1 group-hover:-translate-y-1">
              ✈
            </span>
          </span>
          <span className="hidden font-display text-xl font-bold tracking-wide sm:inline">TravelPlanner</span>
        </Link>

        <DesktopNav links={links} activeHref={activeHref} />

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
            className="relative grid h-10 w-10 place-items-center rounded-lg text-ink-700 hover:bg-page md:hidden"
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav"
            onClick={() => setMobileOpen((o) => !o)}
          >
            {/* Three bars that fold into a cross. */}
            <span aria-hidden className="relative block h-3.5 w-5">
              <span className={cn("absolute left-0 top-0 h-0.5 w-5 rounded bg-current transition-transform duration-300 ease-out", mobileOpen && "translate-y-[6px] rotate-45")} />
              <span className={cn("absolute left-0 top-[6px] h-0.5 w-5 rounded bg-current transition-opacity duration-200", mobileOpen && "opacity-0")} />
              <span className={cn("absolute left-0 top-3 h-0.5 w-5 rounded bg-current transition-transform duration-300 ease-out", mobileOpen && "-translate-y-[6px] -rotate-45")} />
            </span>
          </button>
        </div>
      </div>

      <nav
        id="mobile-nav"
        aria-label="Main (mobile)"
        inert={!mobileOpen}
        className={cn(
          "grid bg-surface transition-[grid-template-rows,border-color] duration-300 ease-out md:hidden",
          mobileOpen ? "grid-rows-[1fr] border-t border-line" : "grid-rows-[0fr] border-t border-transparent",
        )}
      >
        <ul className="mx-auto w-full max-w-6xl overflow-hidden px-4">
          {links.map((l, i) => (
            <li
              key={l.href}
              className={cn(
                "transition-[opacity,transform] duration-300 ease-out first:pt-2 last:pb-2",
                mobileOpen ? "translate-x-0 opacity-100" : "-translate-x-3 opacity-0",
              )}
              style={{ transitionDelay: mobileOpen ? `${60 + i * 40}ms` : "0ms" }}
            >
              <Link
                href={l.href}
                aria-current={isActive(l.href) ? "page" : undefined}
                className={cn(
                  "block rounded-lg px-3 py-2.5 text-base font-medium",
                  isActive(l.href) ? "bg-brand-50 text-brand-700" : "text-ink-700",
                )}
              >
                {l.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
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
        className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm transition-colors hover:bg-page"
      >
        <span className="grid h-8 w-8 place-items-center rounded-full bg-brand-100 font-semibold text-brand-700 ring-2 ring-transparent transition-shadow hover:ring-brand-200" aria-hidden>
          {name.trim().charAt(0).toUpperCase()}
        </span>
        <span className="hidden max-w-32 truncate font-medium text-ink-900 sm:inline">{name}</span>
        <span className={cn("text-ink-400 transition-transform duration-200", open && "rotate-180")} aria-hidden>
          ▾
        </span>
      </button>
      {open && (
        <div role="menu" className="absolute right-0 mt-2 w-56 origin-top-right animate-pop overflow-hidden rounded-lg border border-line bg-surface py-1 shadow-[0_18px_40px_-16px_rgb(20_27_41/0.35)]">
          <p className="border-b border-line px-4 py-2 text-xs text-ink-500">
            Signed in as <span className="font-medium text-ink-700">{humanize(role)}</span>
          </p>
          {accountMenuFor(role).map((item) => (
            <Link key={item.href} href={item.href} role="menuitem" className="block px-4 py-2 text-sm text-ink-700 transition-[background-color,padding] duration-150 hover:bg-page hover:pl-5">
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

/**
 * Desktop menu. One highlight slides to the current section, so moving between
 * sections shows where you went.
 */
function DesktopNav({ links, activeHref }: { links: NavLink[]; activeHref: string | null }) {
  const listRef = useRef<HTMLUListElement>(null);
  const [pill, setPill] = useState<{ left: number; width: number } | null>(null);

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const measure = () => {
      // Measure the <li>: its offsetParent is the list, so offsetLeft is the slot position.
      const el = activeHref ? list.querySelector<HTMLElement>(`a[data-href="${CSS.escape(activeHref)}"]`)?.parentElement ?? null : null;
      setPill(el ? { left: el.offsetLeft, width: el.offsetWidth } : null);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    return () => observer.disconnect();
  }, [activeHref, links]);

  return (
    <nav aria-label="Main" className="hidden flex-1 md:block">
      <ul ref={listRef} className="relative flex items-center gap-1">
        <span
          aria-hidden
          className={cn(
            "absolute inset-y-0 rounded-lg bg-brand-50 transition-[left,width,opacity] duration-300 ease-[var(--ease-out-soft)]",
            pill ? "opacity-100" : "opacity-0",
          )}
          style={pill ?? undefined}
        >
          <span className="absolute inset-x-3 -bottom-[13px] h-0.5 rounded-full bg-brand-600" />
        </span>
        {links.map((l) => (
          <li key={l.href} className="relative">
            <Link
              href={l.href}
              data-href={l.href}
              aria-current={activeHref === l.href ? "page" : undefined}
              className={cn(
                "block rounded-lg px-3 py-2 text-sm font-semibold transition-colors duration-200",
                activeHref === l.href ? "text-brand-700" : "text-ink-700 hover:text-ink-900",
              )}
            >
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
