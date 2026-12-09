"use client";

import { apiFetch } from "@/lib/api/client";
import { Badge, Card } from "@/components/ui";
import { formatDate, formatMoney } from "@/lib/format";
import { ItineraryForm, type Field } from "./form";
import {
  amountField,
  categories,
  cities,
  cityField,
  cityName,
  currencyField,
} from "./fields";
import { DeleteButton } from "./delete-button";
import { PagedItems } from "./paged-items";
import { ActivityImages } from "./activity-images";
import type { Activity, ItineraryDay, ItineraryDetail } from "./types";

const activityFields: Field[] = [
  { name: "name", label: "Activity name", required: true },
  { name: "description", label: "Description", type: "textarea" },
  { name: "time", label: "Time (optional)", type: "time" },
  {
    name: "cost",
    label: "Cost (optional)",
    type: "number",
    min: 0,
    step: "0.01",
  },
  { ...currencyField, required: false },
];
const budgetFields: Field[] = [
  {
    name: "category",
    label: "Category",
    type: "select",
    required: true,
    options: categories,
  },
  amountField,
  currencyField,
  { name: "note", label: "Note", type: "textarea" },
];

function ActivityForm({
  path,
  activity,
}: {
  path: string;
  activity?: Activity;
}) {
  return (
    <ItineraryForm
      fields={activityFields}
      initial={
        activity
          ? {
              name: activity.name,
              description: activity.description,
              time: activity.time ?? "",
              cost: activity.cost === null ? "" : String(activity.cost),
              currency: activity.currency ?? "",
            }
          : {}
      }
      submitLabel={activity ? "Save activity" : "Add activity"}
      validate={(v): Record<string, string> =>
        v.cost?.trim() && !v.currency
          ? { currency: "Choose a currency for this cost." }
          : {}
      }
      onSubmit={async (v) => {
        // ITN-10: null clears optional fields on edit; no price calculations happen here.
        await apiFetch(path, {
          method: activity ? "PATCH" : "POST",
          body: {
            name: v.name.trim(),
            description: v.description ?? "",
            time: v.time || (activity ? null : undefined),
            cost: v.cost?.trim() ? Number(v.cost) : activity ? null : undefined,
            currency: v.cost?.trim() ? v.currency : activity ? null : undefined,
          },
        });
      }}
    />
  );
}

export function DayEditor({
  day,
  itinerary,
}: {
  day: ItineraryDay;
  itinerary: ItineraryDetail;
}) {
  const path = `/itineraries/${itinerary.id}/days/${day.id}`;
  const dayOptions = itinerary.days.map((d) => ({
    value: d.id,
    label: `Day ${d.dayNumber} — ${cityName(d.cityId)}`,
  }));
  const transportFields: Field[] = [
    {
      name: "dayId",
      label: "Day",
      type: "select",
      required: true,
      options: dayOptions,
    },
    { name: "mode", label: "Transport mode", required: true },
    {
      name: "fromCityId",
      label: "From city",
      type: "select",
      required: true,
      options: cities,
    },
    {
      name: "toCityId",
      label: "To city",
      type: "select",
      required: true,
      options: cities,
    },
    amountField,
    currencyField,
  ];
  return (
    <Card
      title={`Day ${day.dayNumber} · ${cityName(day.cityId)}`}
      description={formatDate(day.date)}
    >
      <div className="space-y-6">
        <ItineraryForm
          fields={[
            cityField,
            { name: "notes", label: "Day notes", type: "textarea" },
          ]}
          initial={{ cityId: day.cityId, notes: day.notes }}
          submitLabel="Save day"
          onSubmit={async (v) => {
            await apiFetch(path, { method: "PATCH", body: v });
          }}
        />
        <ItineraryForm
          fields={[
            {
              name: "position",
              label: "Move to day number",
              type: "number",
              required: true,
              min: 1,
              max: itinerary.days.length,
              step: "1",
            },
          ]}
          initial={{ position: String(day.dayNumber) }}
          submitLabel="Move day"
          onSubmit={async (v) => {
            // ITN-08: let the backend renumber days and recalculate dates and city groups.
            await apiFetch(`/itineraries/${itinerary.id}/days/reorder`, {
              method: "PATCH",
              body: { dayId: day.id, position: Number(v.position) },
            });
          }}
        />
        <DeleteButton
          path={path}
          label="Delete day"
          description="This removes the day's activities and costs. Later days move up and their dates change."
        />

        <h3 className="text-lg font-semibold text-ink-900">Activities</h3>
        <PagedItems items={day.activities} empty="No activities for this day">
          {(activity) => (
            <Card key={activity.id} title={activity.name}>
              <div className="space-y-4">
                <p className="text-sm text-ink-700">
                  {activity.time ?? "No time set"} ·{" "}
                  {formatMoney(activity.cost, activity.currency ?? "EGP")}
                </p>
                <ActivityForm
                  key={JSON.stringify(activity)}
                  path={`/activities/${activity.id}`}
                  activity={activity}
                />
                <ActivityImages activity={activity} />
                <DeleteButton
                  path={`/activities/${activity.id}`}
                  label="Delete activity"
                  description="This removes the activity and its cost from the itinerary."
                />
              </div>
            </Card>
          )}
        </PagedItems>
        <Card title="Add an activity">
          <ActivityForm path={`${path}/activities`} />
        </Card>

        <h3 className="text-lg font-semibold text-ink-900">
          Daily budget entries
        </h3>
        <PagedItems
          items={day.budgetEntries}
          empty="No budget entries for this day"
        >
          {(entry) => (
            <Card
              key={entry.id}
              title={`${entry.category.replaceAll("_", " ")} · ${formatMoney(entry.amount, entry.currency)}`}
            >
              <div className="space-y-4">
                <ItineraryForm
                  key={JSON.stringify(entry)}
                  fields={budgetFields}
                  initial={{
                    category: entry.category,
                    amount: String(entry.amount),
                    currency: entry.currency,
                    note: entry.note,
                  }}
                  submitLabel="Save budget entry"
                  onSubmit={async (v) => {
                    await apiFetch(`/budgets/${entry.id}`, {
                      method: "PATCH",
                      body: { ...v, amount: Number(v.amount) },
                    });
                  }}
                />
                <DeleteButton
                  path={`/budgets/${entry.id}`}
                  label="Delete budget entry"
                  description="This removes the entry from the trip's budget."
                />
              </div>
            </Card>
          )}
        </PagedItems>
        <Card title="Add a budget entry">
          <ItineraryForm
            fields={budgetFields}
            initial={{ currency: "EGP" }}
            submitLabel="Add budget entry"
            onSubmit={async (v) => {
              await apiFetch(`${path}/budgets`, {
                method: "POST",
                body: { ...v, amount: Number(v.amount) },
              });
            }}
          />
        </Card>

        <h3 className="text-lg font-semibold text-ink-900">
          Intercity transport
        </h3>
        <PagedItems
          items={day.transportCosts}
          empty="No transport costs for this day"
        >
          {(entry) => (
            <Card
              key={entry.id}
              title={`${entry.mode} · ${formatMoney(entry.amount, entry.currency)}`}
            >
              <div className="space-y-4">
                <ItineraryForm
                  key={JSON.stringify(entry)}
                  fields={transportFields}
                  initial={{
                    dayId: entry.dayId,
                    mode: entry.mode,
                    fromCityId: entry.fromCityId,
                    toCityId: entry.toCityId,
                    amount: String(entry.amount),
                    currency: entry.currency,
                  }}
                  submitLabel="Save transport cost"
                  onSubmit={async (v) => {
                    await apiFetch(`/transport-costs/${entry.id}`, {
                      method: "PATCH",
                      body: { ...v, amount: Number(v.amount) },
                    });
                  }}
                />
                <DeleteButton
                  path={`/transport-costs/${entry.id}`}
                  label="Delete transport cost"
                  description="This removes the transport entry from the trip's budget."
                />
              </div>
            </Card>
          )}
        </PagedItems>
        <Card title="Add a transport cost">
          <ItineraryForm
            fields={transportFields}
            initial={{ dayId: day.id, fromCityId: day.cityId, currency: "EGP" }}
            submitLabel="Add transport cost"
            onSubmit={async (v) => {
              await apiFetch(`/itineraries/${itinerary.id}/transport-costs`, {
                method: "POST",
                body: { ...v, amount: Number(v.amount) },
              });
            }}
          />
        </Card>

        <h3 className="text-lg font-semibold text-ink-900">Linked bookings</h3>
        <PagedItems
          items={day.linkedBookings}
          empty="No linked bookings for this day"
        >
          {(link) => (
            <Card key={link.id} title={`${link.bookingType} booking`}>
              <div className="space-y-3">
                <p className="break-all text-sm text-ink-700">
                  {link.bookingId}
                </p>
                <Badge>{link.status}</Badge>
                <p>
                  {formatMoney(link.amount, link.currency)} ·{" "}
                  {link.countsInBudget
                    ? "Included in budget"
                    : "Not included in budget"}
                </p>
                <DeleteButton
                  path={`/itineraries/${itinerary.id}/bookings/${link.id}`}
                  label="Unlink booking"
                  description="This removes the link and its budget contribution. The booking itself is not cancelled."
                />
              </div>
            </Card>
          )}
        </PagedItems>
        <ItineraryForm
          fields={[
            {
              name: "bookingType",
              label: "Booking type",
              type: "select",
              required: true,
              options: [
                { value: "flight", label: "Flight" },
                { value: "hotel", label: "Hotel" },
              ],
            },
            {
              name: "bookingId",
              label: "Booking ID",
              required: true,
              hint: "Use one of your Confirmed or Completed bookings.",
            },
          ]}
          submitLabel="Link booking"
          validate={(v): Record<string, string> =>
            /^[a-f\d]{24}$/i.test(v.bookingId ?? "")
              ? {}
              : { bookingId: "Enter the 24-character booking ID." }
          }
          onSubmit={async (v) => {
            await apiFetch(`/itineraries/${itinerary.id}/bookings`, {
              method: "POST",
              body: { ...v, dayId: day.id },
            });
          }}
        />
      </div>
    </Card>
  );
}
