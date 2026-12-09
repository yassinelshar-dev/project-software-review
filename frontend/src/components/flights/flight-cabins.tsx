"use client";

import { useEffect, useState } from "react";
import { Alert, Badge, Button, ButtonLink, Card, EmptyState, TextField } from "@/components/ui";
import { formatMoney } from "@/lib/format";
import { cabinBookingIssue, flightBookingIssue, flightInstant } from "@/lib/flights/details";
import type { detailContext } from "@/lib/flights/details";
import type { FlightDetails } from "@/lib/flights/detail-types";
import { routes } from "@/lib/routes";

/** Only cabin selection and traveller count need client state; booking remains Omar's flow. */
export function FlightCabins({ flight, context, now }: {
  flight: FlightDetails;
  context: ReturnType<typeof detailContext>;
  now: number;
}) {
  const [selected, setSelected] = useState(context.cabin);
  const [passengers, setPassengers] = useState(context.passengers);
  const [attempted, setAttempted] = useState(false);
  const [initialPassengerError, setInitialPassengerError] = useState(context.errors.passengers);
  const [currentTime, setCurrentTime] = useState(now);
  useEffect(() => {
    // FLT-30: also disable a flight that departs while its details page remains open.
    const remaining = flightInstant(flight.departureTime) - Date.now();
    if (!Number.isFinite(remaining) || currentTime >= flightInstant(flight.departureTime)) return;
    const timer = window.setTimeout(() => setCurrentTime(Date.now()), Math.min(Math.max(remaining, 0), 2_147_483_647));
    return () => window.clearTimeout(timer);
  }, [flight.departureTime, currentTime]);
  const cabin = flight.cabins.find((item) => item.cabinClass === selected);
  const passengerError = initialPassengerError || (/^[1-9]$/.test(passengers) ? undefined : "Enter 1 to 9 travellers, including infants.");
  const cabinError = cabin ? undefined : "Choose an available cabin.";
  const flightIssue = flightBookingIssue(flight, currentTime);
  const invalidContext = Object.entries(context.errors).some(([key]) => !["cabin", "passengers"].includes(key));
  const canBook = !flightIssue && !context.roundTrip && !invalidContext && !passengerError && cabin && !cabinBookingIssue(cabin);

  return (
    <div className="space-y-5">
      {flightIssue && <Alert tone="warning">{flightIssue}</Alert>}
      {context.roundTrip && <Alert tone="warning" title="Continue your round trip from search">
        Keep your outbound and return choices together. Booking from this details page is unavailable for round trips. Return to search to select both flights and continue.
      </Alert>}
      {invalidContext && <Alert tone="error">This trip link has invalid or repeated preferences. Return to search to check your choices.</Alert>}
      {!flight.cabins.length ? <EmptyState title="No cabins available" description="Cabin fares and availability have not been provided for this flight." /> : (
        <fieldset className="space-y-3" aria-describedby="flight-fare-note">
          <legend className="mb-3 text-xl font-semibold text-ink-900">Choose your cabin</legend>
          <p id="flight-fare-note" className="text-sm text-ink-500">Fare per seated passenger for this flight. This is not a complete booking price.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            {flight.cabins.map((item) => {
              const issue = cabinBookingIssue(item);
              // FLT-30: flight eligibility overrides inventory; form errors do not change cabin availability.
              const availabilityLabel = flightIssue ? "Unavailable" : issue === "Sold out" ? "Sold out" : issue ? "Unavailable" : "Available";
              return <Card key={item._id} title={item.cabinClass} actions={<Badge tone={availabilityLabel === "Available" ? "success" : "warning"}>{availabilityLabel}</Badge>}>
                <div className="space-y-2 text-sm text-ink-700">
                  <p className="text-xl font-semibold text-ink-900">{formatMoney(item.price, flight.airline.currency)}</p>
                  <p>{item.seatsRemaining ?? "Not provided"} seats remaining</p>
                  <p>Free baggage: {item.freeBaggage === undefined ? "Not provided" : `${item.freeBaggage} bag(s) per passenger`}</p>
                  <p>Maximum weight per bag: {item.maxBagWeightKg === undefined ? "Not provided" : `${item.maxBagWeightKg} kg`}</p>
                  <label className="flex items-center gap-2 pt-2 font-medium">
                    <input type="radio" name="flight-cabin" value={item.cabinClass} checked={selected === item.cabinClass}
                      disabled={!!issue || !!flightIssue || context.roundTrip || invalidContext}
                      onChange={() => { setSelected(item.cabinClass); setAttempted(true); }}
                      className="h-4 w-4 accent-brand-600" />
                    Select {item.cabinClass}
                  </label>
                </div>
              </Card>;
            })}
          </div>
          {((attempted || context.errors.cabin || context.cabin) && cabinError) && <p role="alert" className="text-sm text-danger-600">{cabinError}</p>}
        </fieldset>
      )}
      <Card title="Continue to booking">
        <div className="max-w-xl space-y-4">
          <TextField label="Travellers, including infants" type="number" min={1} max={9} step={1} required
            value={passengers} onChange={(event) => { setPassengers(event.target.value); setInitialPassengerError(""); }}
            error={passengerError} hint="1 to 9 travellers. Infants may travel without a seat, so this count is not the number of seats required." />
          <p className="text-sm text-ink-500">Enter each traveller’s details and date of birth during booking. Passenger types, required seats, availability and the final price are confirmed there.</p>
          <div className="flex flex-wrap gap-3">
            {canBook ? <ButtonLink href={routes.bookFlight(flight._id, { cabin: cabin.cabinClass, passengers: Number(passengers) })} prefetch={false}>Continue to booking</ButtonLink>
              : <Button disabled>Continue to booking</Button>}
            <ButtonLink href={context.searchHref} variant="secondary">Return to search</ButtonLink>
          </div>
          {!selected && !flightIssue && !context.roundTrip && <p className="text-sm text-ink-500">Select an available cabin to continue.</p>}
          <p className="text-xs text-ink-500">Seats can change before booking. The booking service rechecks eligibility and calculates the payable total.</p>
        </div>
      </Card>
    </div>
  );
}
