"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckboxField } from "@/components/ui";
import { apiFetch } from "@/lib/api/client";
import { routes } from "@/lib/routes";
import { ItineraryForm } from "./form";
import { countries } from "./fields";
import type { ItinerarySummary } from "./types";

export function ItineraryDetailsForm({
  itinerary,
}: {
  itinerary?: ItinerarySummary;
}) {
  const [selected, setSelected] = useState(itinerary?.countries ?? []);
  const router = useRouter();
  return (
    <ItineraryForm
      fields={[
        { name: "title", label: "Trip title", required: true, maxLength: 100 }, // ITN-01
        {
          name: "startDate",
          label: "Start date",
          type: "date",
          required: true,
        },
        ...(itinerary
          ? [
              {
                name: "visibility",
                label: "Visibility",
                type: "select" as const,
                required: true,
                options: [
                  { value: "private", label: "Private — only you" },
                  { value: "public", label: "Public — anyone can view" },
                ],
              },
            ]
          : []),
      ]}
      initial={
        itinerary
          ? {
              title: itinerary.title,
              startDate: itinerary.startDate,
              visibility: itinerary.visibility,
            }
          : {}
      }
      submitLabel={itinerary ? "Save trip details" : "Create itinerary"}
      validate={(): Record<string, string> =>
        selected.length ? {} : { countries: "Select at least one country." }
      }
      onSubmit={async (values) => {
        const body = {
          title: values.title.trim(),
          startDate: values.startDate,
          countries: selected,
          ...(itinerary ? { visibility: values.visibility } : {}),
        };
        const result = await apiFetch<ItinerarySummary>(
          itinerary ? `/itineraries/${itinerary.id}` : "/itineraries",
          { method: itinerary ? "PATCH" : "POST", body },
        );
        if (!itinerary) router.push(routes.itinerary(result.id));
      }}
    >
      <fieldset className="space-y-3">
        <legend className="mb-2 text-sm font-medium text-ink-700">
          Countries (choose at least one)
        </legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {countries.map((country) => (
            <CheckboxField
              key={country.value}
              label={country.label}
              checked={selected.includes(country.value)}
              onChange={(event) =>
                setSelected(
                  event.target.checked
                    ? [...selected, country.value]
                    : selected.filter((code) => code !== country.value),
                )
              }
            />
          ))}
        </div>
      </fieldset>
    </ItineraryForm>
  );
}
