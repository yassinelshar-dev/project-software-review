import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Badge, ButtonLink, Card, Container, ErrorState, PageHeader } from "@/components/ui";
import { AirlineLogo } from "@/components/flights/airline-logo";
import { FlightCabins } from "@/components/flights/flight-cabins";
import { ApiError } from "@/lib/api/error";
import { serverFetch } from "@/lib/api/server";
import { formatDateTime, formatDuration, formatMoney, humanize } from "@/lib/format";
import { detailContext, flightInstant, isFlightId } from "@/lib/flights/details";
import type { DetailParams } from "@/lib/flights/details";
import type { FlightAirport, FlightDetails } from "@/lib/flights/detail-types";
import { routes } from "@/lib/routes";

// FLT-17/30: dynamic public SSR, with fresh inventory per request. No login required.
export const dynamic = "force-dynamic";
type Props = { params: Promise<{ id: string }>; searchParams: Promise<DetailParams> };

// Request-scoped memoization shares the response between metadata and page, never between visitors.
const loadFlight = cache(async (id: string) => {
  if (!isFlightId(id)) return { kind: "missing" } as const;
  try {
    const flight = await serverFetch<FlightDetails>(`/flights/${id}`, { auth: false, cache: "no-store" });
    return { kind: "found", flight } as const;
  } catch (error) {
    if (error instanceof ApiError && [400, 404].includes(error.status)) return { kind: "missing" } as const;
    return { kind: "error" } as const;
  }
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const result = await loadFlight((await params).id);
  if (result.kind === "missing") notFound();
  if (result.kind !== "found") return { title: "Flight details unavailable", robots: { index: false } };
  const f = result.flight;
  return {
    title: `${f.flightNumber}: ${f.origin.iataCode} to ${f.destination.iataCode} | ${f.airline.name}`,
    description: `View ${f.airline.name} flight ${f.flightNumber} from ${f.origin.name} to ${f.destination.name}: local times, cabins, fares, baggage and cancellation policy.`,
  };
}

function AirportTime({ title, airport, instant }: { title: string; airport: FlightAirport; instant: string }) {
  let time = "Local time unavailable";
  // GEN-06: use UTC instants + the respective airport's IANA zone, including the local date.
  if (Number.isFinite(flightInstant(instant)) && airport.timeZone) {
    try { time = formatDateTime(instant, airport.timeZone); } catch { /* Missing/invalid zones never fall back to the viewer's zone. */ }
  }
  return <div className="min-w-0 space-y-2">
    <h2 className="text-sm font-medium text-ink-500">{title}</h2>
    <p className="text-3xl font-semibold text-brand-700">{airport.iataCode}</p>
    <p className="font-medium text-ink-900">{airport.name}</p>
    <p className="text-sm text-ink-500">{humanize(airport.cityId)}, {airport.countryCode}</p>
    <p className="font-semibold text-ink-900">{time}</p>
    <p className="text-xs text-ink-500">{airport.timeZone || "Airport time zone unavailable"}</p>
  </div>;
}

export default async function FlightDetailsPage({ params, searchParams }: Props) {
  const now = new Date().getTime();
  const { id } = await params;
  const query = await searchParams;
  const context = detailContext(query);
  const result = await loadFlight(id);
  if (result.kind === "missing") notFound();
  if (result.kind === "error") {
    const retry = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      for (const item of Array.isArray(value) ? value : value === undefined ? [] : [value]) retry.append(key, item);
    }
    return <Container className="py-8"><PageHeader title="Flight details" />
      <ErrorState title="Could not load flight" message="Flight details are temporarily unavailable. Please try again."
        action={<div className="flex flex-wrap gap-3"><ButtonLink href={`${routes.flight(id)}?${retry}`} prefetch={false}>Try again</ButtonLink><ButtonLink href={context.searchHref} variant="secondary">Return to search</ButtonLink></div>} />
    </Container>;
  }
  const flight = result.flight;
  const policy = flight.policy;
  return <Container className="space-y-6 py-8">
    <PageHeader title={`Flight ${flight.flightNumber}`} description={`${flight.origin.iataCode} to ${flight.destination.iataCode}`}
      actions={<ButtonLink href={context.searchHref} variant="secondary">Return to search</ButtonLink>} />
    <Card>
      <div className="mb-6 flex flex-wrap items-center gap-4">
        <AirlineLogo url={flight.airline.logoUrl} name={flight.airline.name} code={flight.airline.code} />
        <div className="min-w-0 flex-1"><p className="text-lg font-semibold text-ink-900">{flight.airline.name}</p><p className="text-sm text-ink-500">Airline {flight.airline.code} · {flight.flightNumber}</p></div>
        <Badge tone={flight.status === "Scheduled" ? "info" : "warning"}>{flight.status}</Badge>
      </div>
      <div className="grid gap-6 sm:grid-cols-2">
        <AirportTime title="Departure" airport={flight.origin} instant={flight.departureTime} />
        <AirportTime title="Arrival" airport={flight.destination} instant={flight.arrivalTime} />
      </div>
      <p className="mt-6 border-t border-line pt-4 text-sm text-ink-700">Flight duration: {formatDuration(flight.durationMinutes)}. Dates and times are local to each airport; arrival may be on a different date.</p>
    </Card>
    <FlightCabins key={JSON.stringify([flight._id, flight.departureTime, context])} flight={flight} context={context} now={now} />
    <div className="grid gap-5 md:grid-cols-2">
      <Card title="Extra baggage">
        <div className="space-y-2 text-sm text-ink-700">
          <p>Price per extra bag: {policy?.extraBagPrice == null ? "Not provided" : formatMoney(policy.extraBagPrice, flight.airline.currency)}</p>
          <p>Maximum extra bags per passenger: {policy?.maxExtraBags ?? "Not provided"}</p>
          <p className="text-ink-500">Cabin allowances and maximum bag weights are listed above. Booking confirms applicable baggage charges.</p>
        </div>
      </Card>
      <Card title="Cancellation policy">
        {policy?.cancellationTiers?.length ? <div className="space-y-3 text-sm text-ink-700">
          <ul className="space-y-2">{[...policy.cancellationTiers].sort((a, b) => b.daysBefore - a.daysBefore).map((tier) => <li key={tier.daysBefore}>At least {tier.daysBefore} day(s) before departure: {tier.refundPercentage}% refund.</li>)}</ul>
          {/* FLT-09: explain supplied tiers, never calculate a booking's refund here. */}
          <p className="text-ink-500">The highest threshold not exceeding the days remaining applies. If no tier applies, the refund is 0%. Your booking confirms the applicable refund.</p>
        </div> : <p className="text-sm text-ink-500">No cancellation tiers provided.</p>}
      </Card>
    </div>
  </Container>;
}
