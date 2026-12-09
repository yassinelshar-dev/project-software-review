"use client";
import { apiFetch } from "@/lib/api/client";
import { Alert, Card } from "@/components/ui";
import { ItineraryDetailsForm } from "./itinerary-details-form";
import { DayEditor } from "./day-editor";
import { PagedItems } from "./paged-items";
import { ItineraryForm } from "./form";
import { cityField } from "./fields";
import type { ItineraryDetail } from "./types";

// Only the interactive editing surface is client-rendered. Initial data comes from serverFetch in page.tsx.
export function Editor({ itinerary }: { itinerary: ItineraryDetail }) {
  return (
    <div className="space-y-6">
      <Card title="Trip details">
        <ItineraryDetailsForm
          key={`${itinerary.title}:${itinerary.startDate}:${itinerary.visibility}:${itinerary.countries.join()}`}
          itinerary={itinerary}
        />
      </Card>
      <h2 className="text-xl font-semibold text-ink-900">Your days</h2>
      <PagedItems
        items={itinerary.days}
        empty="Add your first day to start planning"
      >
        {(day) => (
          <DayEditor
            key={`${day.id}:${day.dayNumber}:${day.cityId}:${day.notes}`}
            day={day}
            itinerary={itinerary}
          />
        )}
      </PagedItems>
      {itinerary.days.length >= 60 ? (
        <Alert>
          Maximum of 60 days reached. Remove a day before adding another.
        </Alert>
      ) : (
        <Card
          title="Add a day"
          description="The next date is assigned automatically."
        >
          <ItineraryForm
            fields={[
              cityField,
              { name: "notes", label: "Notes", type: "textarea" },
            ]}
            submitLabel="Add day"
            onSubmit={async (v) => {
              await apiFetch(`/itineraries/${itinerary.id}/days`, {
                method: "POST",
                body: v,
              });
            }}
          />
        </Card>
      )}
    </div>
  );
}
