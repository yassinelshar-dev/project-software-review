"use client";
import { useState } from "react";
import { apiFetch } from "@/lib/api/client";
import { ApiError } from "@/lib/api/error";
import {
  Alert,
  ButtonLink,
  Card,
  EmptyState,
  LoadingState,
  Pagination,
} from "@/components/ui";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { routes } from "@/lib/routes";
import type { Paginated } from "@/lib/api/types";
import { ItineraryForm, type Values } from "./form";
import { airports, cityName } from "./fields";
import type {
  FlightOption,
  FlightSuggestions,
  HotelSuggestions,
  ItineraryDetail,
} from "./types";

// ITN-25/26: interactive searches call itinerary endpoints, which derive dates and reuse backend searches.
export function Suggestions({ itinerary }: { itinerary: ItineraryDetail }) {
  if (!itinerary.days.length)
    return (
      <EmptyState
        title="Add a day to explore hotels and flights"
        description="Suggestions use your itinerary's cities and dates."
      />
    );
  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <Hotels itinerary={itinerary} />
      <Flights itinerary={itinerary} />
    </div>
  );
}

function Hotels({ itinerary }: { itinerary: ItineraryDetail }) {
  const [result, setResult] = useState<HotelSuggestions>();
  const [query, setQuery] = useState<Values>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function search(values: Values, page: number) {
    setBusy(true);
    setError("");
    setResult(undefined);
    try {
      const data = await apiFetch<HotelSuggestions>(
        `/itineraries/${itinerary.id}/hotels`,
        { query: { ...values, page } },
      );
      setResult(data);
      setQuery(values);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card title="Find hotels for your trip">
      <div className="space-y-4">
        <ItineraryForm
          fields={[
            {
              name: "group",
              label: "City group",
              type: "select",
              required: true,
              options: itinerary.groups.map((g, i) => ({
                value: String(i + 1),
                label: `${cityName(g.cityId)} · days ${g.firstDayNumber}–${g.lastDayNumber}`,
              })),
            },
            {
              name: "guests",
              label: "Guests",
              type: "number",
              required: true,
              min: 1,
              step: "1",
            },
            {
              name: "rooms",
              label: "Rooms",
              type: "number",
              required: true,
              min: 1,
              step: "1",
            },
          ]}
          initial={{ group: "1", guests: "2", rooms: "1" }}
          submitLabel="Search hotels"
          refresh={false}
          onSubmit={(v) => search(v, 1)}
        />
        {busy && <LoadingState />}
        {error && <Alert tone="error">{error}</Alert>}
        {result && (
          <>
            <p className="text-sm text-ink-700">
              {formatDate(result.checkInDate)} to{" "}
              {formatDate(result.checkOutDate)}
            </p>
            {result.results.items.length ? (
              result.results.items.map((hotel) => (
                <Card key={hotel._id} title={hotel.name}>
                  <div className="space-y-3">
                    <p>
                      {formatMoney(hotel.pricePerNight, hotel.currency)} per
                      night · {hotel.availableRoomCount} rooms available
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <ButtonLink
                        variant="secondary"
                        href={routes.hotel(hotel._id)}
                      >
                        Hotel details
                      </ButtonLink>
                      <ButtonLink
                        href={routes.bookHotel(hotel._id, {
                          checkIn: result.checkInDate,
                          checkOut: result.checkOutDate,
                          rooms: Number(query.rooms),
                        })}
                      >
                        Choose rooms
                      </ButtonLink>
                    </div>
                  </div>
                </Card>
              ))
            ) : (
              <EmptyState
                title="No available hotels"
                description="Try another group, fewer rooms, or different trip dates."
              />
            )}
            <Pagination
              meta={result.results.meta}
              onPage={(page) => {
                if (!busy)
                  void search(query, page).catch((e) =>
                    setError(
                      e instanceof ApiError
                        ? e.message
                        : "Could not load hotels. Search again to retry.",
                    ),
                  );
              }}
            />
          </>
        )}
      </div>
    </Card>
  );
}

function Flights({ itinerary }: { itinerary: ItineraryDetail }) {
  const [result, setResult] = useState<FlightSuggestions>();
  const [query, setQuery] = useState<Values>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function search(values: Values, page: number) {
    setBusy(true);
    setError("");
    setResult(undefined);
    try {
      const data = await apiFetch<FlightSuggestions>(
        `/itineraries/${itinerary.id}/flights`,
        {
          query: {
            ...values,
            returnDate:
              values.tripType === "round-trip" ? values.returnDate : undefined,
            page,
          },
        },
      );
      setResult(data);
      setQuery(values);
    } finally {
      setBusy(false);
    }
  }
  const changePage = (page: number) => {
    if (!busy)
      void search(query, page).catch((e) =>
        setError(
          e instanceof ApiError
            ? e.message
            : "Could not load flights. Search again to retry.",
        ),
      );
  };
  return (
    <Card
      title="Fly to your first city"
      description={`Destination: ${cityName(itinerary.days[0].cityId)}`}
    >
      <div className="space-y-4">
        <ItineraryForm
          fields={[
            {
              name: "departureAirport",
              label: "Origin airport",
              type: "select",
              required: true,
              options: airports,
            },
            {
              name: "arrivalAirport",
              label: "Destination airport (optional)",
              type: "select",
              options: airports,
              hint: "Leave blank to let the server select the airport in your first city.",
            },
            {
              name: "tripType",
              label: "Trip type",
              type: "select",
              required: true,
              options: [
                { value: "one-way", label: "One way" },
                { value: "round-trip", label: "Round trip" },
              ],
            },
            {
              name: "departureDate",
              label: "Departure date",
              type: "date",
              required: true,
            },
            {
              name: "returnDate",
              label: "Return date (round trip)",
              type: "date",
            },
            {
              name: "adults",
              label: "Adults",
              type: "number",
              required: true,
              min: 0,
              step: "1",
            },
            {
              name: "children",
              label: "Children",
              type: "number",
              required: true,
              min: 0,
              step: "1",
            },
            {
              name: "infants",
              label: "Infants",
              type: "number",
              required: true,
              min: 0,
              step: "1",
            },
            {
              name: "cabinClass",
              label: "Cabin",
              type: "select",
              options: ["Economy", "Premium Economy", "Business", "First"].map(
                (value) => ({ value, label: value }),
              ),
            },
            {
              name: "sortBy",
              label: "Sort",
              type: "select",
              required: true,
              options: [
                { value: "price", label: "Price" },
                { value: "duration", label: "Duration" },
                { value: "departureTime", label: "Departure time" },
              ],
            },
          ]}
          initial={{
            tripType: "one-way",
            departureDate: itinerary.startDate,
            returnDate: itinerary.endDate ?? "",
            adults: "1",
            children: "0",
            infants: "0",
            sortBy: "price",
          }}
          submitLabel="Search flights"
          refresh={false}
          validate={(v) => {
            const errors: Record<string, string> = {};
            if (Number(v.adults) + Number(v.children) < 1)
              errors.adults = "Select at least one adult or child.";
            if (
              v.tripType === "round-trip" &&
              (!v.returnDate || v.returnDate < v.departureDate)
            )
              errors.returnDate = "Choose a return date on or after departure.";
            return errors;
          }}
          onSubmit={(v) => search(v, 1)}
        />
        {busy && <LoadingState />}
        {error && <Alert tone="error">{error}</Alert>}
        {result && (
          <>
            <FlightLeg
              title="Outbound flights"
              data={result.results.outbound}
              onPage={changePage}
            />
            {result.results.return && (
              <FlightLeg
                title="Return flights"
                data={result.results.return}
                onPage={changePage}
              />
            )}
          </>
        )}
      </div>
    </Card>
  );
}

function FlightLeg({
  title,
  data,
  onPage,
}: {
  title: string;
  data: Paginated<FlightOption>;
  onPage: (page: number) => void;
}) {
  return (
    <div className="space-y-3">
      <h3 className="font-semibold text-ink-900">{title}</h3>
      {data.items.length ? (
        data.items.map((flight) => (
          <Card
            key={`${flight.flightId}:${flight.cabinId}`}
            title={`${flight.flightNumber} · ${flight.cabinClass}`}
          >
            <div className="space-y-2 text-sm text-ink-700">
              {/* GEN-06: each endpoint is displayed in its airport's local time zone. */}
              <p>
                {flight.origin.iataCode}:{" "}
                {formatDateTime(flight.departureTime, flight.origin.timeZone)}
              </p>
              <p>
                {flight.destination.iataCode}:{" "}
                {formatDateTime(
                  flight.arrivalTime,
                  flight.destination.timeZone,
                )}
              </p>
              <p>{formatMoney(flight.totalPrice, flight.currency)} total</p>
              <ButtonLink
                href={routes.flight(flight.flightId)}
                variant="secondary"
              >
                Flight details
              </ButtonLink>
            </div>
          </Card>
        ))
      ) : (
        <EmptyState
          title="No matching flights"
          description="Try other dates, airports, or a different cabin."
        />
      )}
      <Pagination meta={data.meta} onPage={onPage} />
    </div>
  );
}
