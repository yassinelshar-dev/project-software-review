import Link from "next/link";
import { cn } from "@/lib/cn";

export function Tabs({ items }: { items: { label: string; href: string; active: boolean }[] }) {
  return (
    <nav aria-label="Filter" className="flex gap-1 overflow-x-auto border-b border-line">
      {items.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          aria-current={t.active ? "page" : undefined}
          className={cn(
            "whitespace-nowrap border-b-2 px-4 py-2 text-sm font-medium",
            t.active ? "border-brand-600 text-brand-600" : "border-transparent text-ink-500 hover:text-ink-900",
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}