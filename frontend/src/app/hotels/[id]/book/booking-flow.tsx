"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PaymentStep } from "@/components/shared/payment-step";
import { Alert, Button, Card, EmptyState, SelectField } from "@/components/ui";
import { apiFetch } from "@/lib/api/client";
import { ApiError, errorMessage } from "@/lib/api/error";
import { cn } from "@/lib/cn";
import { formatDate, formatMoney } from "@/lib/format";
import type { FreeRoom, HotelBooking } from "@/lib/hotel-bookings";
import { routes } from "@/lib/routes";

type Guests = { adults: number; childrenAges: number[] };
type Step = "select" | "pay" | "confirming" | "done" | "expired";

const ages = Array.from({ length: 18 }, (_, a) => ({ value: String(a), label: a === 0 ? "Under 1" : `${a} years` }));

/** HTL-16 (choose rooms and guests) → HTL-18 (10-minute hold) → PAY-01 (payment) → HTL-17 (confirmation). */
export function BookingFlow(props: {
  hotelId: string;
  checkIn: string;
  checkOut: string;
  roomsWanted: number;
  rooms: FreeRoom[];
  currency: string;
}) {
  const { hotelId, checkIn, checkOut, roomsWanted, rooms, currency } = props;
  const router = useRouter();
  const [picked, setPicked] = useState<Record<string, Guests>>({});
  const [step, setStep] = useState<Step>("select");
  const [booking, setBooking] = useState<HotelBooking | null>(null);
  const [error, setError] = useState<React.ReactNode | null>(null);
  const [busy, setBusy] = useState(false);

  const chosen = rooms.filter((r) => picked[r.roomId]);
  const adults = chosen.reduce((n, r) => n + picked[r.roomId].adults, 0);

  function toggle(room: FreeRoom) {
    setError(null);
    setPicked((p) => {
      const next = { ...p };
      if (next[room.roomId]) delete next[room.roomId];
      else next[room.roomId] = { adults: Math.min(2, room.maxOccupancy), childrenAges: [] };
      return next;
    });
  }
  const setGuests = (id: string, g: Guests) => setPicked((p) => ({ ...p, [id]: g }));

  async function reserve() {
    // HTL-16: at least one room and one adult; each room within its maximum occupancy (enforced by the inputs).
    if (!chosen.length) return setError("Choose at least one room.");
    if (adults < 1) return setError("A reservation needs at least one adult.");
    setBusy(true);
    setError(null);
    try {
      const created = await apiFetch<HotelBooking>("/hotel-bookings", {
        method: "POST",
        body: {
          hotelId,
          checkInDate: checkIn,
          checkOutDate: checkOut,
          rooms: chosen.map((r) => ({ roomId: r.roomId, ...picked[r.roomId] })),
        },
      });
      setBooking(created);
      setStep("pay");
    } catch (e) {
      if (e instanceof ApiError && e.code === "ROOM_NOT_AVAILABLE") {
        setError(`${e.message} The list below has been refreshed.`);
        setPicked({});
        router.refresh();
      } else if (e instanceof ApiError && e.code === "EMAIL_NOT_VERIFIED") {
        setError(
          <>
            Please verify your email address before booking.{" "}
            <Link href={routes.account} className="font-medium underline">
              Go to your account
            </Link>{" "}
            to resend the link.
          </>,
        );
      } else {
        setError(errorMessage(e));
      }
    } finally {
      setBusy(false);
    }
  }

  /** The webhook confirms the reservation (PAY-01); wait briefly for it. */
  async function onPaid() {
    if (!booking) return;
    setStep("confirming");
    for (let i = 0; i < 10; i++) {
      try {
        const b = await apiFetch<HotelBooking>(`/hotel-bookings/${booking._id}`);
        if (b.status === "Confirmed") {
          setBooking(b);
          return setStep("done");
        }
        if (b.status === "Expired") return setStep("expired");
      } catch {
        /* retry */
      }
      await new Promise((r) => setTimeout(r, 2000));
    }
    setStep("done"); // still processing: the detail page shows the final status
  }

  if (step === "done" && booking) {
    const confirmed = booking.status === "Confirmed";
    return (
      <Card className="p-6">
        <Alert tone={confirmed ? "success" : "info"} title={confirmed ? "Reservation confirmed" : "Payment received"}>
          {confirmed ? (
            <>
              Your booking reference is <strong>{booking.reference}</strong>. A confirmation was added to your notifications.
            </>
          ) : (
            "We're waiting for the payment confirmation. Your reservation's status will update in My reservations."
          )}
        </Alert>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button onClick={() => router.push(routes.myHotelBooking(booking._id))}>View reservation</Button>
          <Button variant="secondary" onClick={() => router.push(routes.myHotelBookings)}>
            My reservations
          </Button>
        </div>
      </Card>
    );
  }

  if (step === "expired") {
    return (
      <Card className="p-6">
        <Alert tone="warning" title="Your hold expired">
          The rooms were held for 10 minutes and have been released. You can choose rooms again.
        </Alert>
        <Button
          className="mt-4"
          onClick={() => {
            setBooking(null);
            setPicked({});
            setStep("select");
            router.refresh();
          }}
        >
          Choose rooms again
        </Button>
      </Card>
    );
  }

  if ((step === "pay" || step === "confirming") && booking) {
    return (
      <div className="space-y-4">
        <Card className="p-5">
          {/* The 10-minute hold countdown is shown by <PaymentStep> below. */}
          <h2 className="text-base font-semibold text-ink-900">Your rooms are held</h2>
          <p className="text-sm text-ink-700">
            {formatDate(booking.checkInDate)} – {formatDate(booking.checkOutDate)} · {booking.nights} night
            {booking.nights === 1 ? "" : "s"}
          </p>
          <ul className="mt-3 divide-y divide-line text-sm">
            {booking.rooms.map((r) => (
              <li key={r.roomId} className="flex justify-between gap-2 py-2">
                <span>
                  Room {r.roomNumber} · {r.type} · {r.adults} adult{r.adults === 1 ? "" : "s"}
                  {r.childrenAges.length ? `, ${r.childrenAges.length} child${r.childrenAges.length === 1 ? "" : "ren"}` : ""}
                </span>
                <span className="text-ink-500">{formatMoney(r.pricePerNight, booking.currency)} / night</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 flex justify-between border-t border-line pt-3 text-base font-semibold text-ink-900">
            <span>Total</span>
            <span>{formatMoney(booking.totalAmount, booking.currency)}</span>
          </p>
        </Card>
        {step === "confirming" ? (
          <Alert tone="info">Confirming your payment…</Alert>
        ) : (
          <PaymentStep bookingType="hotel" bookingId={booking._id} onPaid={() => void onPaid()} onExpired={() => setStep("expired")} />
        )}
      </div>
    );
  }

  if (!rooms.length) {
    return (
      <EmptyState
        title="No rooms are free for these dates"
        description="Try other dates, or pick another hotel."
        action={
          <Link href={routes.hotels} className="text-sm font-medium text-brand-700 hover:underline">
            Search hotels
          </Link>
        }
      />
    );
  }

  return (
    <div>
      <p className="mb-3 text-sm text-ink-700">
        Choose {roomsWanted === 1 ? "a room" : `your ${roomsWanted} rooms`} and who stays in each. Prices are for the whole stay.
      </p>
      <ul className="space-y-3">
        {rooms.map((room) => {
          const g = picked[room.roomId];
          const left = g ? room.maxOccupancy - g.adults - g.childrenAges.length : 0;
          return (
            <li key={room.roomId}>
              <Card className={cn("p-4", g && "border-brand-600 ring-1 ring-brand-600")}>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <h2 className="text-base font-semibold text-ink-900">
                      {room.type} · Room {room.roomNumber}
                    </h2>
                    <p className="text-sm text-ink-700">
                      {room.beds} bed{room.beds === 1 ? "" : "s"} · up to {room.maxOccupancy} guest{room.maxOccupancy === 1 ? "" : "s"}
                    </p>
                    <p className="mt-1 text-sm text-ink-500">
                      {formatMoney(room.pricePerNight, currency)} / night · <strong className="text-ink-900">{formatMoney(room.totalPrice, currency)}</strong> for{" "}
                      {room.nights} night{room.nights === 1 ? "" : "s"}
                    </p>
                  </div>
                  <Button variant={g ? "secondary" : "primary"} size="sm" onClick={() => toggle(room)} aria-pressed={!!g}>
                    {g ? "Remove" : "Select"}
                  </Button>
                </div>
                {g && (
                  <div className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-2">
                    <SelectField
                      label="Adults"
                      value={String(g.adults)}
                      onChange={(e) => setGuests(room.roomId, { ...g, adults: Number(e.target.value) })}
                      options={Array.from({ length: room.maxOccupancy - g.childrenAges.length + 1 }, (_, n) => ({ value: String(n), label: String(n) }))}
                    />
                    <div className="space-y-2">
                      {g.childrenAges.map((age, i) => (
                        <div key={i} className="flex items-end gap-2">
                          <SelectField
                            label={`Child ${i + 1} age`}
                            value={String(age)}
                            onChange={(e) =>
                              setGuests(room.roomId, { ...g, childrenAges: g.childrenAges.map((a, j) => (j === i ? Number(e.target.value) : a)) })
                            }
                            options={ages}
                          />
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setGuests(room.roomId, { ...g, childrenAges: g.childrenAges.filter((_, j) => j !== i) })}
                            aria-label={`Remove child ${i + 1}`}
                          >
                            Remove
                          </Button>
                        </div>
                      ))}
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={left < 1}
                        onClick={() => setGuests(room.roomId, { ...g, childrenAges: [...g.childrenAges, 5] })}
                      >
                        + Add a child (0–17)
                      </Button>
                    </div>
                  </div>
                )}
              </Card>
            </li>
          );
        })}
      </ul>

      {error && (
        <Alert tone="error" className="mt-4">
          {error}
        </Alert>
      )}
      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-ink-700">
          {chosen.length} of {roomsWanted} room{roomsWanted === 1 ? "" : "s"} chosen
          {chosen.length > 0 && chosen.length !== roomsWanted ? " (you can book a different number)" : ""}
        </p>
        <Button onClick={() => void reserve()} loading={busy} disabled={!chosen.length}>
          Hold rooms and continue to payment
        </Button>
      </div>
    </div>
  );
}
