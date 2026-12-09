import type { ReactNode } from "react";
import { Badge, Card } from "@/components/ui";
import { formatDuration, formatMoney } from "@/lib/format";
import { localTime } from "@/lib/flights/format";
import type { FlightOption } from "@/lib/flights/search-types";

export function FlightResultCard({ option, action }: { option: FlightOption; action: ReactNode }) {
  return (
    <Card className="min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold text-ink-900">{option.airline.name} - {option.flightNumber}</h3>
        <Badge>{option.cabinClass}</Badge>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div><p className="font-medium text-ink-900">{option.origin.iataCode} - {option.origin.name}</p><p className="text-sm text-ink-700">Departs {localTime(option.departureTime, option.origin.timeZone)}</p><p className="text-xs text-ink-500">{option.origin.timeZone}</p></div>
        <div><p className="font-medium text-ink-900">{option.destination.iataCode} - {option.destination.name}</p><p className="text-sm text-ink-700">Arrives {localTime(option.arrivalTime, option.destination.timeZone)}</p><p className="text-xs text-ink-500">{option.destination.timeZone}</p></div>
      </div>
      <p className="mt-3 text-sm text-ink-700">{formatDuration(option.durationMinutes)} - {option.seatsRemaining} seats remaining</p>
      <p className="mt-1 text-sm text-ink-500">Baggage: {option.freeBaggage} free bag(s), up to {option.maxBagWeightKg} kg each</p>
      <dl className="mt-4 space-y-1 border-t border-line pt-3 text-sm">
        <div className="flex flex-wrap justify-between gap-2"><dt>Cabin fare per adult / child</dt><dd>{formatMoney(option.price, option.currency)}</dd></div>
        <div className="flex flex-wrap justify-between gap-2 font-semibold text-ink-900"><dt>Party total for this leg</dt><dd>{formatMoney(option.totalPrice, option.currency)}</dd></div>
      </dl>
      <p className="mt-1 text-xs text-ink-500">Party quote includes infant fares; extra baggage is chosen at booking.</p>
      <div className="mt-4">{action}</div>
    </Card>
  );
}
