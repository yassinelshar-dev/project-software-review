import Form from "next/form";
import type { FormEventHandler } from "react";
import { ButtonLink, Card, SelectField, TextField } from "@/components/ui";
import { hotelDestinations, hotelLocation } from "@/lib/hotels/destinations";
import type { HotelSearchErrors, HotelSearchValues } from "@/lib/hotels/types";
import { routes } from "@/lib/routes";
import { SearchSubmit } from "./search-submit";

/** HTL-11/12: reusable on the home page; GET submission intentionally omits page (reset to 1). */
export function HotelSearchForm({ values, errors, today, compact = false, submitting = false, onSubmit }: {
  values: HotelSearchValues; errors: HotelSearchErrors; today: string; compact?: boolean;
  submitting?: boolean; onSubmit?: FormEventHandler<HTMLFormElement>;
}) {
  const countries = hotelDestinations.countries.map((country) => ({ value: country.code, label: country.name }));
  const cities = hotelDestinations.cities.map((city) => ({ value: city.city_id, label: hotelLocation(city.city_id, city.country_code) }));
  if (values.countryCode && !countries.some((country) => country.value === values.countryCode)) countries.unshift({ value: values.countryCode, label: "Unrecognized country - choose again" });
  if (values.cityId && !cities.some((city) => city.value === values.cityId)) cities.unshift({ value: values.cityId, label: "Unrecognized city - choose again" });
  const filtersOpen = Boolean(values.minPrice || values.maxPrice || values.minRating || values.sortBy !== "price" || values.sortOrder !== "asc");

  return (
    <Card title="Where would you like to stay?" description="Choose a city, a country, or both. All prices are in EGP.">
      <Form action={routes.hotels} className="space-y-5" aria-label="Hotel search" onSubmit={onSubmit} noValidate={!!onSubmit}>
        <input type="hidden" name="currency" value="EGP" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <SelectField label="Country" name="countryCode" options={countries} placeholder="Any country" defaultValue={values.countryCode} error={errors.countryCode} />
          <SelectField label="City" name="cityId" options={cities} placeholder="Any city" defaultValue={values.cityId} error={errors.cityId} />
          <TextField label="Check-in" name="checkInDate" type="date" min={today} required defaultValue={values.checkInDate} error={errors.checkInDate} />
          <TextField label="Check-out" name="checkOutDate" type="date" min={values.checkInDate || today} required defaultValue={values.checkOutDate} error={errors.checkOutDate} />
          <TextField label="Guests" name="guests" type="number" min={1} step={1} required defaultValue={values.guests} error={errors.guests} />
          <TextField label="Rooms" name="rooms" type="number" min={1} step={1} required defaultValue={values.rooms} error={errors.rooms} />
          <p className="self-end text-xs text-ink-500 sm:col-span-2">Dates use UTC today. Room and guest assignments are chosen when you book.</p>
        </div>
        {!compact && <details open={filtersOpen} className="rounded-lg border border-line p-4">
          <summary className="cursor-pointer text-sm font-medium text-ink-700">Price, guest rating and sorting</summary>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <TextField label="Minimum price / night (EGP)" name="minPrice" type="number" min={0} step="any" defaultValue={values.minPrice} error={errors.minPrice} hint="Cheapest qualifying room; inclusive." />
            <TextField label="Maximum price / night (EGP)" name="maxPrice" type="number" min={0} step="any" defaultValue={values.maxPrice} error={errors.maxPrice} />
            <TextField label="Minimum guest rating" name="minRating" type="number" min={1} max={5} step="any" defaultValue={values.minRating} error={errors.minRating} hint="1 to 5; excludes hotels without ratings." />
            <SelectField label="Sort by" name="sortBy" defaultValue={values.sortBy} error={errors.sortBy} options={[{ value: "price", label: "Price per night" }, { value: "rating", label: "Guest rating" }]} />
            <SelectField label="Order" name="sortOrder" defaultValue={values.sortOrder} error={errors.sortOrder} options={[{ value: "asc", label: "Ascending (low to high)" }, { value: "desc", label: "Descending (high to low)" }]} />
          </div>
        </details>}
        <div className="flex flex-wrap items-center gap-3">
          <SearchSubmit submitting={submitting} />
          {!compact && <ButtonLink href={routes.hotels} variant="ghost">Clear search</ButtonLink>}
        </div>
      </Form>
    </Card>
  );
}
