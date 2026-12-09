import Link from "next/link";
import { routes } from "@/lib/routes";

const footerLink = "rounded transition-colors duration-200 hover:text-signal-300";

export function SiteFooter() {
  return (
    <footer className="mt-16 bg-tarmac-900 text-ink-400">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 text-sm sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p className="flex items-center gap-2">
          <span aria-hidden className="text-signal-400">✈</span>
          © {new Date().getFullYear()} TravelPlanner, Software Project I
        </p>
        <nav aria-label="Footer" className="flex gap-5">
          <Link href={routes.flights} className={footerLink}>Flights</Link>
          <Link href={routes.hotels} className={footerLink}>Hotels</Link>
          <Link href={routes.blog} className={footerLink}>Blog</Link>
          <Link href={routes.terms} className={footerLink}>Terms</Link>
        </nav>
      </div>
    </footer>
  );
}
