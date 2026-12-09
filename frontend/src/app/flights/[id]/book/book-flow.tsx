"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Alert, Badge, Button, ButtonLink, LoadingState, TextField, useToast } from "@/components/ui";
import { PaymentStep } from "@/components/shared/payment-step";
import { BookingDetails } from "@/components/flights/booking-details";
import { apiFetch } from "@/lib/api/client";
import { ApiError, errorMessage } from "@/lib/api/error";
import { formatMoney, humanize } from "@/lib/format";
import { downloadFile } from "@/lib/flights/download";
import { flightLinks } from "@/lib/flights/links";
import type { BookingSummary, FlightBookingItem, HoldResult, SummarySegment, BookingPassenger } from "@/lib/flights/types";

// Client Component: the passenger form, the 10-minute hold and the payment step are interactive.
type Step = "passengers" | "summary" | "pay" | "paid" | "expired";
interface Row {
  fullName: string;
  dateOfBirth: string;
  passportNumber: string;
  extraBags: string;
}
type Errors = Record<string, string>;

const emptyRow = (): Row => ({ fullName: "", dateOfBirth: "", passportNumber: "", extraBags: "0" });
const today = () => new Date().toISOString().slice(0, 10);

/** GEN-02: field-level checks before anything is sent (the backend validates again). */
function validate(rows: Row[]): Errors {
  const errors: Errors = {};
  const seen = new Set<string>();
  rows.forEach((r, i) => {
    const name = r.fullName.trim();
    if (name.length < 2 || name.length > 100) errors[`${i}.fullName`] = "Enter the full name (2-100 characters)";
    if (!r.dateOfBirth) errors[`${i}.dateOfBirth`] = "Enter the date of birth";
    else if (r.dateOfBirth > today()) errors[`${i}.dateOfBirth`] = "Date of birth cannot be in the future";
    const id = r.passportNumber.trim().toUpperCase();
    if (!/^[A-Z0-9]{5,20}$/.test(id)) errors[`${i}.passportNumber`] = "Use 5-20 letters or digits";
    else if (seen.has(id)) errors[`${i}.passportNumber`] = "This passport/ID number is used twice";
    else seen.add(id);
    const bags = Number(r.extraBags);
    if (!Number.isInteger(bags) || bags < 0 || bags > 10) errors[`${i}.extraBags`] = "Enter 0 or more whole bags";
  });
  return errors;
}

/** Backend field names like "passengers.0.fullName" -> "0.fullName". */
function mapServerErrors(e: ApiError): Errors {
  const out: Errors = {};
  for (const [field, msg] of Object.entries(e.fieldErrors)) {
    const m = /^passengers(?:\.|\[)(\d+)\]?\.(\w+)$/.exec(field);
    out[m ? `${m[1]}.${m[2]}` : field] = msg;
  }
  return out;
}

/** The trip (one or two flights) and the passengers with their server-calculated type and fare. */
function TripSummary({ summary }: { summary: Pick<BookingSummary, "tripType" | "segments" | "passengers" | "seatCount" | "baggageTotal" | "totalAmount" | "currency"> }) {
  const label = (i: number) => (summary.tripType === "round-trip" ? (i === 0 ? "Outbound" : "Return") : "Flight");
  return (
    <div className="space-y-4 rounded-[var(--radius-card)] border border-line bg-surface p-5 text-sm text-ink-700">
      {summary.segments.map((s: SummarySegment, i: number) => (
        <div key={`${s.flightNumber}-${i}`}>
          <p className="text-xs text-ink-500">{label(i)}</p>
          <p className="font-medium text-ink-900">
            Flight {s.flightNumber} · {s.cabinClass}
          </p>
          <p>
            {s.from} → {s.to}
          </p>
          <p>Departs {s.departureLocal}</p>
          <p>Arrives {s.arrivalLocal}</p>
        </div>
      ))}
      <ul className="divide-y divide-line">
        {summary.passengers.map((p: BookingPassenger) => (
          <li key={p.passportNumber} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span className="flex items-center gap-2">
              {p.fullName}
              {p.type && <Badge>{humanize(p.type)}</Badge>}
            </span>
            <span className="text-ink-500">
              ID {p.passportNumber} · {p.extraBags} extra bag(s)
              {p.baggageFee > 0 && ` (${formatMoney(p.baggageFee, summary.currency)})`}
              {p.fare !== undefined && ` · Fare ${formatMoney(p.fare, summary.currency)}`}
            </span>
          </li>
        ))}
      </ul>
      <div className="space-y-1 border-t border-line pt-3">
        <p className="text-xs text-ink-500">
          {summary.seatCount} seat(s) on each flight. Infants (under 2) travel without a seat and pay 10% of the fare.
        </p>
        {summary.baggageTotal > 0 && (
          <p className="flex justify-between">
            <span>Extra baggage</span>
            <span>{formatMoney(summary.baggageTotal, summary.currency)}</span>
          </p>
        )}
        <p className="flex justify-between text-base font-semibold text-ink-900">
          <span>Total{summary.tripType === "round-trip" ? " (whole trip)" : ""}</span>
          <span>{formatMoney(summary.totalAmount, summary.currency)}</span>
        </p>
      </div>
    </div>
  );
}

/**
 * `seats` is the number of travellers (one form each, infants included). `returnId` makes it a round trip:
 * ONE booking, ONE payment, ONE reference (FLT-12).
 */
export function BookFlightFlow({
  flightId,
  cabin,
  seats,
  returnId,
}: {
  flightId: string;
  cabin: string;
  seats: number;
  returnId?: string;
}) {
  const [step, setStep] = useState<Step>("passengers");
  const [rows, setRows] = useState<Row[]>(() => Array.from({ length: seats }, emptyRow));
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string>();
  const [summary, setSummary] = useState<BookingSummary | null>(null);
  const [hold, setHold] = useState<HoldResult | null>(null);
  const [busy, setBusy] = useState(false);

  const body = {
    flightId,
    ...(returnId ? { returnFlightId: returnId } : {}),
    cabinClass: cabin,
    passengers: rows.map((r) => ({
      fullName: r.fullName.trim(),
      dateOfBirth: r.dateOfBirth,
      passportNumber: r.passportNumber.trim(),
      extraBags: Number(r.extraBags || 0),
    })),
  };

  const update = (i: number, key: keyof Row, value: string) => {
    setRows((all) => all.map((r, idx) => (idx === i ? { ...r, [key]: value } : r)));
    setErrors((all) => {
      const { [`${i}.${key}`]: _removed, ...rest } = all;
      void _removed;
      return rest;
    });
  };

  /** FLT-19 + FLT-21: validate on the server and show the summary (nothing is reserved yet). */
  const review = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(undefined);
    const local = validate(rows);
    setErrors(local);
    if (Object.keys(local).length) return;
    setBusy(true);
    try {
      setSummary(await apiFetch<BookingSummary>("/flight-bookings", { method: "POST", body }));
      setStep("summary");
    } catch (err) {
      if (err instanceof ApiError) setErrors(mapServerErrors(err));
      setFormError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  /** FLT-22: reserve the seats (on both flights of a round trip) for 10 minutes, then pay. */
  const proceed = async () => {
    setFormError(undefined);
    setBusy(true);
    try {
      setHold(await apiFetch<HoldResult>("/flight-bookings/hold", { method: "POST", body }));
      setStep("pay");
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const restart = () => {
    setHold(null);
    setSummary(null);
    setFormError(undefined);
    setStep("passengers");
  };

  if (step === "paid" && hold) return <Confirmation bookingId={hold.bookingId} />;

  if (step === "expired")
    return (
      <div className="space-y-4">
        <Alert tone="warning" title="The hold has ended">
          Your seats were held for 10 minutes and are released now. Start the booking again to choose seats.
        </Alert>
        <Button onClick={restart}>Start again</Button>
      </div>
    );

  if (step === "pay" && hold)
    return (
      <div className="space-y-6">
        <TripSummary summary={hold} />
        <PaymentStep
          bookingType="flight"
          bookingId={hold.bookingId}
          onPaid={() => setStep("paid")}
          onExpired={() => setStep("expired")}
        />
      </div>
    );

  if (step === "summary" && summary)
    return (
      <div className="space-y-5">
        <h2 className="text-lg font-semibold text-ink-900">Review your booking</h2>
        <TripSummary summary={summary} />
        <Alert tone="info">
          When you continue, your seats are held for 10 minutes while you pay
          {summary.tripType === "round-trip" ? " (on both flights, with one payment)" : ""}. The final price is confirmed by the server.
        </Alert>
        {formError && <Alert tone="error">{formError}</Alert>}
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          <Button variant="secondary" onClick={() => setStep("passengers")} disabled={busy}>
            Back
          </Button>
          <Button onClick={proceed} loading={busy}>
            Continue to payment
          </Button>
        </div>
      </div>
    );

  return (
    <form onSubmit={review} noValidate className="space-y-6">
      <p className="text-sm text-ink-500">
        {returnId ? "Round trip" : "One way"} · {seats} traveller(s) · {cabin} cabin. Enter the details exactly as they
        appear on the passport or ID. The type of each passenger (adult 12+, child 2-11, infant under 2) is worked out
        from the date of birth on the day of the outbound flight. Each booking needs at least one adult, and no more
        infants than adults.
      </p>
      {rows.map((r, i) => (
        <fieldset key={i} className="rounded-[var(--radius-card)] border border-line bg-surface p-4">
          <legend className="px-1 text-sm font-semibold text-ink-900">Passenger {i + 1}</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Full name"
              required
              autoComplete="name"
              value={r.fullName}
              onChange={(e) => update(i, "fullName", e.target.value)}
              error={errors[`${i}.fullName`]}
            />
            <TextField
              label="Date of birth"
              type="date"
              required
              max={today()}
              value={r.dateOfBirth}
              onChange={(e) => update(i, "dateOfBirth", e.target.value)}
              error={errors[`${i}.dateOfBirth`]}
            />
            <TextField
              label="Passport / ID number"
              required
              maxLength={20}
              value={r.passportNumber}
              onChange={(e) => update(i, "passportNumber", e.target.value)}
              error={errors[`${i}.passportNumber`]}
            />
            <TextField
              label="Extra bags"
              type="number"
              inputMode="numeric"
              min={0}
              value={r.extraBags}
              onChange={(e) => update(i, "extraBags", e.target.value)}
              hint="Up to the airline's maximum; the fee is added to your total"
              error={errors[`${i}.extraBags`]}
            />
          </div>
        </fieldset>
      ))}
      {formError && <Alert tone="error">{formError}</Alert>}
      <div className="flex flex-col-reverse gap-2 sm:flex-row">
        <ButtonLink href={flightLinks.search} variant="secondary">
          Back to search
        </ButtonLink>
        <Button type="submit" loading={busy}>
          Review booking
        </Button>
      </div>
    </form>
  );
}

/** FLT-23: confirmation page with the reference and the e-ticket. */
function Confirmation({ bookingId }: { bookingId: string }) {
  const toast = useToast();
  const [booking, setBooking] = useState<FlightBookingItem | null>(null);
  const [error, setError] = useState<string>();
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    let active = true;
    apiFetch<FlightBookingItem>(`/flight-bookings/${bookingId}`)
      .then((b) => {
        if (active) setBooking(b);
      })
      .catch((e) => {
        if (active) setError(errorMessage(e));
      });
    return () => {
      active = false;
    };
  }, [bookingId]);

  const ticket = async () => {
    setDownloading(true);
    try {
      await downloadFile(`/flight-bookings/${bookingId}/e-ticket`, "e-ticket.pdf");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setDownloading(false);
    }
  };

  if (error) return <Alert tone="error">{error}</Alert>;
  if (!booking) return <LoadingState label="Loading your booking..." />;
  return (
    <div className="space-y-5">
      <Alert tone="success" title="Booking confirmed">
        A confirmation was sent to your notifications. Keep your reference: {booking.reference}.
      </Alert>
      <BookingDetails booking={booking} />
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button onClick={ticket} loading={downloading}>
          Download e-ticket (PDF)
        </Button>
        <ButtonLink href={flightLinks.myBookings()} variant="secondary">
          My flight bookings
        </ButtonLink>
      </div>
    </div>
  );
}
