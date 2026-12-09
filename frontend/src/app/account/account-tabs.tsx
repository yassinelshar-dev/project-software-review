"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { routes } from "@/lib/routes";

const tabs = [
  { href: routes.account, label: "Profile" },
  { href: routes.accountSecurity, label: "Password & security" },
];

export function AccountTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="Account sections" className="border-b border-line">
      <ul className="-mb-px flex gap-4">
        {tabs.map((t) => {
          const active = pathname === t.href;
          return (
            <li key={t.href}>
              <Link
                href={t.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-block border-b-2 px-1 pb-3 text-sm font-medium",
                  active ? "border-brand-600 text-brand-700" : "border-transparent text-ink-500 hover:text-ink-900",
                )}
              >
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
