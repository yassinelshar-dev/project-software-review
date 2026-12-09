"use client";

import { useState } from "react";
import { Alert, Button, ButtonLink, Card, EmptyState, Pagination } from "@/components/ui";
import { formatMoney } from "@/lib/format";
import { localTime } from "@/lib/flights/format";
import { flightBookingHref, optionKey, returnSelectionError } from "@/lib/flights/selection";
import type { FlightOption, FlightOptionsPage, FlightSearchQuery, FlightSearchResponse } from "@/lib/flights/search-types";
import { routes } from "@/lib/routes";
import { FlightResultCard } from "./flight-result-card";

/** SSR provides the cards; client state handles selection, retained over shared-page navigation. */
export function FlightSearchResults({ data, query }: { data: FlightSearchResponse; query: FlightSearchQuery }) {
  const [outbound, setOutbound] = useState<FlightOption>();
  const [inbound, setInbound] = useState<FlightOption>();
  const [feedback, setFeedback] = useState("");
  const roundTrip = query.tripType === "round-trip";
  const href = flightBookingHref(query, outbound, inbound);
  const chooseOutbound = (option: FlightOption) => {
    setOutbound(option);
    if (inbound && returnSelectionError(option, inbound)) {
      setInbound(undefined);
      setFeedback("Outbound selected. Your previous return is incompatible; choose a return flight again.");
    } else setFeedback("Outbound selected. Choose a compatible return flight.");
  };
  const renderLeg = (leg: FlightOptionsPage, returning: boolean) => {
    const title = returning ? "Return flights" : roundTrip ? "Outbound flights" : "Available flights";
    const selected = returning ? inbound : outbound;
    return (
      <section aria-label={title} className="stagger min-w-0 space-y-4">
        <h2 className="text-xl font-semibold text-ink-900">{title} ({leg.meta.totalItems} options)</h2>
        {leg.items.map((option) => {
          const reason = returning ? outbound ? returnSelectionError(outbound, option) : "Select an outbound flight first." : null;
          const active = selected && optionKey(selected) === optionKey(option);
          const bookingHref = !roundTrip ? flightBookingHref(query, option) : null;
          return <FlightResultCard key={optionKey(option)} option={option} action={bookingHref ? (
            <ButtonLink href={bookingHref} prefetch={false}>Continue to booking</ButtonLink>
          ) : (
            <div className="space-y-2">
              <Button variant={active ? "secondary" : "primary"} aria-pressed={Boolean(active)} disabled={Boolean(reason)} onClick={() => {
                if (!returning) chooseOutbound(option);
                else { setInbound(option); setFeedback("Return selected. Your trip is ready to continue to booking."); }
              }}>{active ? "Selected" : returning ? "Select return" : "Select outbound"}</Button>
              {reason && <p className="text-sm text-ink-500">{reason}</p>}
            </div>
          )} />;
        })}
        {!leg.items.length && <EmptyState title={leg.meta.totalItems ? "No flights on this page" : "No flights found"} description={leg.meta.totalItems ? "Use the shared page control to return to an earlier page." : "Try different dates, airports or broader filters."} />}
      </section>
    );
  };
  const summary = (title: string, option?: FlightOption) => <div>
    <p className="font-medium text-ink-900">{title}</p>
    {option ? <p className="text-sm text-ink-700">{option.flightNumber} - {option.cabinClass} - {option.origin.iataCode} to {option.destination.iataCode}<br />{localTime(option.departureTime, option.origin.timeZone)} ({option.origin.timeZone})<br />Party quote for this leg: {formatMoney(option.totalPrice, option.currency)}</p> : <p className="text-sm text-ink-500">Choose a flight below.</p>}
  </div>;
  // GEN-05: one backend page controls BOTH legs; use the larger total so neither is stranded.
  const paging = data.return && data.return.meta.totalPages > data.outbound.meta.totalPages ? data.return.meta : data.outbound.meta;
  return (
    <div className="space-y-5">
      <Alert tone="info">{data.passengers.adults} adult(s), {data.passengers.children} child(ren), {data.passengers.infants} infant(s); {data.passengers.seatsRequired} seats required per flight. Availability and fares are checked again at booking. The booking form receives the total number of travellers; enter dates of birth matching this search to confirm passenger types and the final price.</Alert>
      {roundTrip && <Card title="Your round trip" description="One booking for both flights. Choose the same cabin class on both legs.">
        <div className="grid gap-4 sm:grid-cols-2">{summary("Outbound", outbound)}{summary("Return", inbound)}</div>
        <div role="status" aria-live="polite" className="mt-3 text-sm text-ink-700">{feedback || "Select both flights to continue."}</div>
        <div className="mt-4 flex flex-wrap gap-3">
          {href ? <ButtonLink href={href} prefetch={false}>Continue to booking</ButtonLink> : <Button disabled>Choose both flights</Button>}
          {(outbound || inbound) && <Button variant="ghost" onClick={() => { setOutbound(undefined); setInbound(undefined); setFeedback("Selections cleared."); }}>Clear selections</Button>}
        </div>
        <p className="mt-3 text-xs text-ink-500">Each leg shows its server quote. The booking summary confirms the whole-trip total, passenger types and any extra baggage before payment.</p>
      </Card>}
      <div className={roundTrip ? "grid items-start gap-6 lg:grid-cols-2" : "space-y-4"}>
        {renderLeg(data.outbound, false)}
        {roundTrip && data.return && renderLeg(data.return, true)}
      </div>
      {paging.totalPages > 1 && <div className="space-y-2">
        <p className="text-sm text-ink-500">Page controls apply to both legs. Your selections remain while paging within this search.</p>
        {query.page <= paging.totalPages ? <Pagination meta={paging} basePath={routes.flights} query={query} /> : <ButtonLink href={`${routes.flights}?${new URLSearchParams(Object.entries({ ...query, page: 1 }).map(([key, value]) => [key, String(value)]))}`} variant="secondary">First page</ButtonLink>}
      </div>}
      {paging.totalPages <= 1 && query.page > 1 && <ButtonLink href={`${routes.flights}?${new URLSearchParams(Object.entries({ ...query, page: 1 }).map(([key, value]) => [key, String(value)]))}`} variant="secondary">First page</ButtonLink>}
    </div>
  );
}
