"use client";

import { useState, type FormEventHandler } from "react";
import { useFormStatus } from "react-dom";
import Form from "next/form";
import { Button, ButtonLink, Card, SelectField, TextField } from "@/components/ui";
import { airportLabel, searchAirports } from "@/lib/flights/airports";
import { CABIN_CLASSES } from "@/lib/flights/search-types";
import type { FlightSearchErrors, FlightSearchValues } from "@/lib/flights/search-types";
import { routes } from "@/lib/routes";

function SearchSubmit({ submitting = false }: { submitting?: boolean }) {
  const { pending } = useFormStatus();
  const busy = pending || submitting;
  return <Button type="submit" loading={busy}>{busy ? "Searching flights..." : "Search flights"}</Button>;
}

/** FLT-11/12: reusable GET form; changing search criteria resets pagination. */
export function FlightSearchForm({ values, errors, compact = false, submitting = false, onSubmit }: {
  values: FlightSearchValues; errors: FlightSearchErrors; compact?: boolean;
  submitting?: boolean; onSubmit?: FormEventHandler<HTMLFormElement>;
}) {
  const [tripType, setTripType] = useState(values.tripType);
  const options = searchAirports.map((airport) => ({ value: airport.iataCode, label: airportLabel(airport) }));
  const airportOptions = (value: string) => value && !options.some((option) => option.value === value)
    ? [{ value, label: "Unrecognized airport - choose again" }, ...options] : options;
  return (
    <Card title="Where would you like to fly?" description="Official airports, local travel dates and prices in EGP.">
      <Form action={routes.flights} className="space-y-5" aria-label="Flight search" onSubmit={onSubmit} noValidate={!!onSubmit}>
        <input type="hidden" name="currency" value="EGP" />
        <div className="grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <SelectField label="Trip type" name="tripType" value={tripType} onChange={(e) => setTripType(e.target.value)} error={errors.tripType} options={[{ value: "one-way", label: "One-way" }, { value: "round-trip", label: "Round-trip" }]} />
          <SelectField label="Departure airport" name="departureAirport" required placeholder="Choose departure" options={airportOptions(values.departureAirport)} defaultValue={values.departureAirport} error={errors.departureAirport} />
          <SelectField label="Arrival airport" name="arrivalAirport" required placeholder="Choose arrival" options={airportOptions(values.arrivalAirport)} defaultValue={values.arrivalAirport} error={errors.arrivalAirport} />
          <TextField label="Departure date" name="departureDate" type="date" required defaultValue={values.departureDate} error={errors.departureDate} hint="Local calendar date at your departure airport." />
          <TextField label="Return date" name="returnDate" type="date" disabled={tripType !== "round-trip"} required={tripType === "round-trip"} defaultValue={values.returnDate} error={errors.returnDate} hint="For round trips; local date at the return airport." />
          <SelectField label="Cabin class" name="cabinClass" placeholder="Any cabin" options={CABIN_CLASSES.map((cabin) => ({ value: cabin, label: cabin }))} defaultValue={values.cabinClass} error={errors.cabinClass} />
          <TextField label="Adults (12+)" name="adults" type="number" min={1} max={9} step={1} required defaultValue={values.adults} error={errors.adults} />
          <TextField label="Children (2-11)" name="children" type="number" min={0} max={8} step={1} required defaultValue={values.children} error={errors.children} />
          <TextField label="Infants (under 2)" name="infants" type="number" min={0} max={4} step={1} required defaultValue={values.infants} error={errors.infants} />
        </div>
        <p className="text-xs text-ink-500">Up to 9 travellers including infants. Adults and children take seats and pay full fare. Infants take no seat and pay 10%; at most one infant per adult. Ages are checked from dates of birth at booking.</p>
        {!compact && <details open={Boolean(values.minPrice || values.maxPrice || values.sortBy !== "price" || values.sortOrder !== "asc")} className="rounded-lg border border-line p-4">
          <summary className="cursor-pointer text-sm font-medium text-ink-700">Price and sorting</summary>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <TextField label="Minimum cabin fare (EGP)" name="minPrice" type="number" min={0} step="any" defaultValue={values.minPrice} error={errors.minPrice} hint="Inclusive fare per seated passenger, per leg; not the party total." />
            <TextField label="Maximum cabin fare (EGP)" name="maxPrice" type="number" min={0} step="any" defaultValue={values.maxPrice} error={errors.maxPrice} />
            <SelectField label="Sort by" name="sortBy" defaultValue={values.sortBy} error={errors.sortBy} options={[{ value: "price", label: "Cabin fare" }, { value: "duration", label: "Duration" }, { value: "departureTime", label: "Departure time" }]} />
            <SelectField label="Order" name="sortOrder" defaultValue={values.sortOrder} error={errors.sortOrder} options={[{ value: "asc", label: "Ascending" }, { value: "desc", label: "Descending" }]} />
          </div>
        </details>}
        <div className="flex flex-wrap gap-3"><SearchSubmit submitting={submitting} />{!compact && <ButtonLink href={routes.flights} variant="ghost">Clear search</ButtonLink>}</div>
      </Form>
    </Card>
  );
}
