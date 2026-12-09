import type { Metadata } from "next";
import { Barlow, Barlow_Condensed } from "next/font/google";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { ToastProvider } from "@/components/ui";
import { AuthProvider } from "@/lib/auth/auth-context";
import "./globals.css";

// Barlow is drawn from road and wayfinding signage: it suits a travel product.
const barlow = Barlow({ variable: "--font-barlow", subsets: ["latin"], weight: ["400", "500", "600", "700"] });
const barlowCondensed = Barlow_Condensed({ variable: "--font-barlow-condensed", subsets: ["latin"], weight: ["500", "600", "700"] });

export const metadata: Metadata = {
  title: {
    default: "TravelPlanner: flights, hotels and itineraries",
    template: "%s | TravelPlanner",
  },
  description:
    "Search and book flights and hotels, plan itineraries with budgets, and share trips with other travellers.",
};

/**
 * The shell of every page. It reads no cookies itself, so public pages below
 * it can still be static or ISR; the header learns who is logged in on the
 * client (AuthProvider), and protected areas check on the server.
 */
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${barlow.variable} ${barlowCondensed.variable} h-full`}>
      <body className="flex min-h-full flex-col">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2"
        >
          Skip to content
        </a>
        <ToastProvider>
          <AuthProvider>
            <SiteHeader />
            <main id="main" className="flex-1">
              {children}
            </main>
            <SiteFooter />
          </AuthProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
