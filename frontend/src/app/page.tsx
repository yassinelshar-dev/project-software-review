import type { Metadata } from "next";
import Link from "next/link";
import { Container } from "@/components/ui";
import { DepartureBoard } from "@/components/home/departure-board";
import { HomeSearch } from "@/components/home/home-search";
import { routes } from "@/lib/routes";

/*
 * Home page: public static shell with interactive search entry controls.
 * Static page (no cookies read): it is prerendered at build time.
 */
export const metadata: Metadata = {
  title: { absolute: "TravelPlanner: flights, hotels and itineraries" },
  description: "Start a one-way or round-trip flight search, find hotels for your stay, and plan your next trip with TravelPlanner.",
};

const features = [
  { title: "Flights", text: "Search one-way and round trips, pick your seats and book in minutes.", href: routes.flights, icon: "✈", action: "Search flights" },
  { title: "Hotels", text: "Compare rooms, read reviews from real guests and reserve your stay.", href: routes.hotels, icon: "⌂", action: "Find a hotel" },
  { title: "Itineraries", text: "Plan every day of your trip with a budget, then share it with others.", href: routes.publicItineraries, icon: "◷", action: "Browse itineraries" },
  { title: "Community", text: "Read travel stories and tips from other travellers on the blog.", href: routes.blog, icon: "✎", action: "Read the blog" },
];

export default function HomePage() {
  return (
    <>
      <section className="relative overflow-hidden bg-tarmac-900 text-white">
        {/* Runway lights: a dashed line that drifts across the hero floor. */}
        <svg aria-hidden className="pointer-events-none absolute inset-x-0 bottom-24 h-2 w-full opacity-30" preserveAspectRatio="none">
          <line x1="0" y1="1" x2="100%" y2="1" stroke="var(--color-signal-400)" strokeWidth="2" className="route-path" />
        </svg>
        <Container className="grid items-center gap-10 pb-36 pt-12 sm:pt-20 lg:grid-cols-[1.1fr_1fr] lg:pb-40">
          <div>
            <h1 className="animate-title text-5xl leading-[0.95] text-white sm:text-6xl lg:text-7xl">
              Plan, book and share your next trip
            </h1>
            <p className="mt-5 max-w-md animate-fade text-lg text-ink-400 [animation-delay:250ms]">
              Flights, hotels and day-by-day itineraries with budgets, all in one place.
            </p>
          </div>
          <div className="flex animate-rise justify-center [animation-delay:200ms] lg:justify-end">
            <DepartureBoard />
          </div>
        </Container>
      </section>

      <Container className="relative z-10 -mt-24 animate-rise [animation-delay:350ms]">
        <div className="rounded-2xl bg-page p-3 shadow-[0_30px_60px_-30px_rgb(20_27_41/0.45)] ring-1 ring-line sm:p-5">
          <HomeSearch />
        </div>
      </Container>

      <Container className="py-16">
        <h2 className="text-3xl text-ink-900">Everything for the trip, in one place</h2>
        <ul className="mt-6 divide-y divide-line overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface">
          {features.map((f) => (
            <li key={f.title}>
              <Link
                href={f.href}
                className="group relative grid grid-cols-[3rem_1fr] items-center gap-x-4 gap-y-1 px-5 py-5 transition-colors duration-200 hover:bg-brand-50 sm:grid-cols-[3rem_10rem_1fr_auto] sm:px-6"
              >
                {/* Signal bar slides in on hover, like a gate light coming on. */}
                <span aria-hidden className="absolute inset-y-0 left-0 w-1 origin-top scale-y-0 bg-signal-400 transition-transform duration-300 ease-out group-hover:scale-y-100" />
                <span aria-hidden className="row-span-2 grid h-12 w-12 place-items-center rounded-xl bg-tarmac-900 text-xl text-signal-400 transition-transform duration-300 ease-out group-hover:-rotate-6 group-hover:scale-105 sm:row-span-1">
                  {f.icon}
                </span>
                <span className="font-display text-2xl font-semibold text-ink-900">{f.title}</span>
                <span className="text-sm text-ink-500 sm:text-base">{f.text}</span>
                <span className="hidden text-sm font-semibold text-brand-700 transition-transform duration-300 ease-out group-hover:translate-x-1 sm:block">
                  {f.action}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Container>
    </>
  );
}
