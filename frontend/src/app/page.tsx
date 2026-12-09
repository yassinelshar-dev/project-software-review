import type { Metadata } from "next";
import { ButtonLink, Card, Container } from "@/components/ui";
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
  { title: "Flights", text: "Search one-way and round trips, pick your seats and book in minutes.", href: routes.flights, icon: "✈️" },
  { title: "Hotels", text: "Compare rooms, read reviews from real guests and reserve your stay.", href: routes.hotels, icon: "🏨" },
  { title: "Itineraries", text: "Plan every day of your trip with a budget, then share it with others.", href: routes.publicItineraries, icon: "🗺️" },
  { title: "Community", text: "Read travel stories and tips from other travellers on the blog.", href: routes.blog, icon: "✍️" },
];

export default function HomePage() {
  return (
    <>
      <section className="border-b border-line bg-gradient-to-b from-brand-50 to-page">
        <Container className="py-16 sm:py-24">
          <h1 className="max-w-2xl text-4xl font-bold tracking-tight text-ink-900 sm:text-5xl">
            Plan, book and share your next trip
          </h1>
          <p className="mt-4 max-w-xl text-lg text-ink-500">
            Flights, hotels and day-by-day itineraries with budgets, all in one place.
          </p>
          <div className="mt-8"><HomeSearch /></div>
          <div className="mt-8 flex flex-wrap gap-3">
            <ButtonLink href={routes.flights} size="lg">Search flights</ButtonLink>
            <ButtonLink href={routes.hotels} size="lg" variant="secondary">Find a hotel</ButtonLink>
          </div>
        </Container>
      </section>
      <Container className="py-12">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {features.map((f) => (
            <Card key={f.title} className="flex flex-col">
              <div className="text-3xl" aria-hidden>{f.icon}</div>
              <h2 className="mt-3 font-semibold text-ink-900">{f.title}</h2>
              <p className="mt-1 flex-1 text-sm text-ink-500">{f.text}</p>
              <ButtonLink href={f.href} variant="ghost" size="sm" className="mt-4 self-start px-0">
                Explore →
              </ButtonLink>
            </Card>
          ))}
        </div>
      </Container>
    </>
  );
}
