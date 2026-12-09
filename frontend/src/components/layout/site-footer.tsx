import Link from "next/link";
import { routes } from "@/lib/routes";

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-line bg-surface">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-6 text-sm text-ink-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>© {new Date().getFullYear()} TravelPlanner · Software Project I</p>
        <nav aria-label="Footer" className="flex gap-4">
          <Link href={routes.flights} className="hover:text-ink-900">Flights</Link>
          <Link href={routes.hotels} className="hover:text-ink-900">Hotels</Link>
          <Link href={routes.blog} className="hover:text-ink-900">Blog</Link>
          <Link href={routes.terms} className="hover:text-ink-900">Terms</Link>
        </nav>
      </div>
    </footer>
  );
}
