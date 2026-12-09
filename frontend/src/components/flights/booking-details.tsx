import { Badge, Card } from "@/components/ui";
import { RefundStatus } from "@/components/shared/refund-status";
import { formatMoney, humanize } from "@/lib/format";
import { localTime } from "@/lib/flights/format";
import type { FlightBookingItem } from "@/lib/flights/types";
import { StatusBadge } from "./status-badge";

function Leg(props: {
  title: string; flightNumber: string; cabin: string; from: string; to: string;
  departs: string; departsZone: string | null; arrives: string; arrivesZone: string | null;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div>
        <p className="text-xs text-ink-500">
          {props.title} · Flight {props.flightNumber} · {props.cabin}
        </p>
        <p className="font-medium text-ink-900">
          {props.from} → {props.to}
        </p>
      </div>
      <div className="text-sm text-ink-700">
        <p>
          <span className="text-ink-500">Departs: </span>
          {localTime(props.departs, props.departsZone)}
        </p>
        <p>
          <span className="text-ink-500">Arrives: </span>
          {localTime(props.arrives, props.arrivesZone)}
        </p>
      </div>
    </div>
  );
}

export function BookingDetails({ booking: b }: { booking: FlightBookingItem }) {
  const r = b.returnSegment;
  return (
    <Card className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs text-ink-500">Booking reference</p>
          <p className="text-xl font-semibold tracking-wide text-ink-900">{b.reference ?? "Awaiting payment"}</p>
        </div>
        <div className="flex items-center gap-2">
          {r && <Badge tone="info">Round trip</Badge>}
          <StatusBadge status={b.status} />
        </div>
      </div>

      <Leg
        title={r ? "Outbound" : "Flight"} flightNumber={b.flightNumber} cabin={b.cabinClass}
        from={b.departureAirport} to={b.arrivalAirport}
        departs={b.departureTime} departsZone={b.departureTimeZone}
        arrives={b.arrivalTime} arrivesZone={b.arrivalTimeZone}
      />
      {r && (
        <Leg
          title="Return" flightNumber={r.flightNumber} cabin={r.cabinClass}
          from={r.departureAirport} to={r.arrivalAirport}
          departs={r.departureTime} departsZone={r.departureTimeZone}
          arrives={r.arrivalTime} arrivesZone={r.arrivalTimeZone}
        />
      )}

      <div>
        <p className="mb-1 text-sm font-semibold text-ink-900">
          Passengers <span className="font-normal text-ink-500">· {b.seatCount} seat(s) on each flight</span>
        </p>
        <ul className="divide-y divide-line text-sm text-ink-700">
          {b.passengers.map((p) => (
            <li key={p.passportNumber} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span className="flex items-center gap-2">
                {p.fullName}
                {p.type && <Badge>{humanize(p.type)}</Badge>}
              </span>
              <span className="text-ink-500">
                ID {p.passportNumber} · {p.extraBags} extra bag(s)
                {p.baggageFee > 0 && ` (${formatMoney(p.baggageFee, b.currency)})`}
                {p.fare !== undefined && ` · Fare ${formatMoney(p.fare, b.currency)}`}
              </span>
            </li>
          ))}
        </ul>
        {b.passengers.some((p) => p.type === "infant") && (
          <p className="mt-2 text-xs text-ink-500">Infants (under 2) travel without a seat and pay 10% of the fare.</p>
        )}
      </div>

      <div className="space-y-1 border-t border-line pt-4 text-sm text-ink-700">
        {b.baggageTotal > 0 && (
          <p className="flex justify-between">
            <span>Extra baggage</span>
            <span>{formatMoney(b.baggageTotal, b.currency)}</span>
          </p>
        )}
        <p className="flex justify-between text-base font-semibold text-ink-900">
          <span>Total{r ? " (whole trip)" : ""}</span>
          <span>{formatMoney(b.totalAmount, b.currency)}</span>
        </p>
        {b.status === "Cancelled" && (
          <div className="space-y-2 pt-3">
            <p>Cancelled{b.cancelledBy === "provider" ? " by the airline" : ""}.</p>
            {b.refundId ? (
              <RefundStatus refundId={b.refundId} />
            ) : b.refundStatus === "failed" ? (
              <p>The refund could not be created automatically. Please contact support.</p>
            ) : (
              <p>No refund applies to this cancellation.</p>
            )}
          </div>
        )}
      </div>
    </Card>
  );
}
