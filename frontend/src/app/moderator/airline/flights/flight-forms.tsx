"use client";

import { useRef, useState } from "react";
import { Alert, Button, SelectField, TextField } from "@/components/ui";
import { apiFetch } from "@/lib/api/client";
import { ApiError, errorMessage } from "@/lib/api/error";
import { airportLabel, searchAirports } from "@/lib/flights/airports";
import { CABIN_CLASSES } from "@/lib/flights/search-types";
import { blankCabin, blankFlight, cabinDraft, cabinValues, flightDraft, flightValues, type AssignedAirline, type CabinDraft, type FieldErrors, type FlightDraft, type ManagedCabin, type ManagedFlight } from "@/lib/flights/management";

/** GEN-02/16: synchronous duplicate guard; a successful write is never retried on refresh failure. */
function useSave<T>(onSaved: (value: T) => Promise<void>) {
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [uncertain, setUncertain] = useState(false);
  async function save(path: string, method: string, body: object, validation: FieldErrors) {
    if (lock.current || uncertain) return;
    setErrors(validation); setFailure(null);
    if (Object.keys(validation).length) return;
    lock.current = true; setBusy(true);
    try {
      const result = await apiFetch<T>(path, { method, body });
      await onSaved(result);
    } catch (error) {
      setErrors(error instanceof ApiError ? error.fieldErrors : {});
      setFailure(errorMessage(error));
      // No idempotency key exists for creation. A lost response may already have committed.
      if (!(error instanceof ApiError) || error.status === 0 || error.status >= 500) setUncertain(true);
    } finally { lock.current = false; setBusy(false); }
  }
  return { busy, errors, save, feedback: <>
    {failure && <Alert tone="error">{failure}</Alert>}
    {errors.form && <Alert tone="error">{errors.form}</Alert>}
    {uncertain && <Alert tone="warning">The result is uncertain. Refresh the flight list and check the saved flight or cabin before trying again. This form is locked to prevent a duplicate request.</Alert>}
  </>, uncertain };
}

const airportOptions = searchAirports.map((airport) => ({ value: airport.iataCode, label: airportLabel(airport) }));

export function FlightForm({ airline, flight, disabled, onSaved, onClose }: {
  airline: AssignedAirline; flight?: ManagedFlight; disabled: boolean;
  onSaved: (flight: ManagedFlight) => Promise<void>; onClose: () => void;
}) {
  const [draft, setDraft] = useState<FlightDraft>(() => flight ? flightDraft(flight) : { ...blankFlight });
  const save = useSave<ManagedFlight>(async (value) => {
    // Mutation response is a FlightResponseDto, not the enriched /mine response.
    const origin = searchAirports.find((a) => a.iataCode === value.departureAirport) ?? null;
    const destination = searchAirports.find((a) => a.iataCode === value.arrivalAirport) ?? null;
    await onSaved({ ...flight, ...value, origin, destination, currency: airline.currency, departureLocal: null, arrivalLocal: null, cabins: flight?.cabins ?? [] });
  });
  const set = (key: keyof FlightDraft, value: string) => setDraft((old) => ({ ...old, [key]: value, ...(key === "departureAirport" ? { departureOffset: "" } : key === "arrivalAirport" ? { arrivalOffset: "" } : {}) }));
  const locked = disabled || save.busy || save.uncertain;
  return <form aria-label={flight ? `Edit flight ${flight.flightNumber}` : "Create flight"} noValidate className="space-y-4" onSubmit={(event) => {
    event.preventDefault();
    if (disabled) return;
    const { body, errors } = flightValues(draft, searchAirports, flight);
    void save.save(flight ? `/flights/${flight._id}` : "/flights", flight ? "PATCH" : "POST", flight ? body : { ...body, airlineId: airline._id }, errors);
  }}>
    {save.feedback}
    {flight && <Alert>Flight number and airline are fixed. Airport changes are rejected if any booking history exists. Schedule changes notify confirmed passengers through the existing service.</Alert>}
    <fieldset disabled={locked} className="space-y-4">
      <TextField label="Flight number" value={draft.flightNumber} onChange={(event) => set("flightNumber", event.target.value)} disabled={!!flight || locked} required error={save.errors.flightNumber} />
      <div className="grid gap-4 md:grid-cols-2">
        {(["departure", "arrival"] as const).map((side) => {
          const airport = searchAirports.find((a) => a.iataCode === draft[`${side}Airport`]);
          const label = side === "departure" ? "Departure" : "Arrival";
          return <div key={side} className="min-w-0 space-y-4">
            <SelectField label={`${label} airport`} options={airportOptions} placeholder="Choose an airport" value={draft[`${side}Airport`]} onChange={(event) => set(`${side}Airport`, event.target.value)} required error={save.errors[`${side}Airport`]} />
            <TextField label={`${label} local date and time`} type="datetime-local" step="1" value={draft[`${side}Local`]} onChange={(event) => set(`${side}Local`, event.target.value)} required error={save.errors[`${side}Local`]} hint={airport ? `Local time in ${airport.timeZone}` : "Choose the airport first."} />
            <TextField label={`${label} UTC offset (optional)`} placeholder="+02:00" value={draft[`${side}Offset`]} onChange={(event) => set(`${side}Offset`, event.target.value)} error={save.errors[`${side}Offset`]} hint="For a repeated daylight-saving time, enter its matching offset, for example -04:00." />
          </div>;
        })}
      </div>
    </fieldset>
    <div className="flex flex-wrap gap-2"><Button type="submit" loading={save.busy} disabled={locked}>{flight ? "Save schedule" : "Create flight"}</Button><Button variant="secondary" disabled={save.busy} onClick={onClose}>Close form</Button></div>
  </form>;
}

export function CabinForm({ flight, cabin, disabled, onSaved, onClose }: {
  flight: ManagedFlight; cabin?: ManagedCabin; disabled: boolean;
  onSaved: (cabin: ManagedCabin) => Promise<void>; onClose: () => void;
}) {
  const [draft, setDraft] = useState<CabinDraft>(() => cabin ? cabinDraft(cabin) : { ...blankCabin });
  const save = useSave<ManagedCabin>(onSaved);
  const set = (key: keyof CabinDraft, value: string) => setDraft((old) => ({ ...old, [key]: value }));
  return <form aria-label={cabin ? `Edit ${cabin.cabinClass} cabin` : "Add cabin"} noValidate className="space-y-4" onSubmit={(event) => {
    event.preventDefault();
    if (disabled) return;
    const { body, errors } = cabinValues(draft, flight.cabins, cabin);
    void save.save(`/flights/${flight._id}/cabins${cabin ? `/${cabin._id}` : ""}`, cabin ? "PATCH" : "POST", body, errors);
  }}>
    {save.feedback}
    <fieldset disabled={disabled || save.busy || save.uncertain} className="space-y-4">
      <SelectField label="Cabin class" value={draft.cabinClass} onChange={(event) => set("cabinClass", event.target.value)} required disabled={!!cabin} options={CABIN_CLASSES.filter((value) => cabin || !flight.cabins.some((item) => item.cabinClass === value)).map((value) => ({ value, label: value }))} placeholder="Choose a cabin class" error={save.errors.cabinClass} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Seat capacity" type="number" min="1" step="1" required value={draft.seatCount} onChange={(event) => set("seatCount", event.target.value)} error={save.errors.seatCount} hint={cabin ? `${cabin.bookedSeats} booked + ${cabin.heldSeats} held. Availability is checked again on save.` : undefined} />
        <TextField label="Price (EGP)" type="number" min="0" step="any" required value={draft.price} onChange={(event) => set("price", event.target.value)} error={save.errors.price} hint="Existing bookings keep their agreed price." />
        <TextField label="Free baggage (bags)" type="number" min="0" step="1" required value={draft.freeBaggage} onChange={(event) => set("freeBaggage", event.target.value)} error={save.errors.freeBaggage} />
        <TextField label="Maximum weight per bag (kg)" type="number" min="0" step="any" required value={draft.maxBagWeightKg} onChange={(event) => set("maxBagWeightKg", event.target.value)} error={save.errors.maxBagWeightKg} />
      </div>
    </fieldset>
    <div className="flex flex-wrap gap-2"><Button type="submit" loading={save.busy} disabled={disabled || save.uncertain}>{cabin ? "Save cabin" : "Add cabin"}</Button><Button variant="secondary" disabled={save.busy} onClick={onClose}>Close cabin form</Button></div>
  </form>;
}
