"use client";

/**
 * <PaymentStep bookingType bookingId onPaid onExpired /> (team contract).
 * Owner: Youssef Khafagy (PAY-01..PAY-04). Used by the flight booking
 * (Omar Hashem) and hotel booking (Mohamed Hashad) pages after a hold.
 *
 *   1. Show the provider's policies and record acceptance (PAY-02).
 *   2. Create the payment; the server takes the amount from the booking,
 *      never from the browser (PAY-01, PAY-04).
 *   3. Card form (Stripe Elements): the card goes straight to Stripe and never
 *      touches our servers. A declined card can be retried until the hold ends.
 *   4. Wait for the backend to confirm (the Stripe webhook confirms the
 *      booking), then call onPaid(). When the 10-minute hold ends, onExpired().
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import type { Appearance } from "@stripe/stripe-js";
import { Alert, Button, CheckboxField, LoadingState } from "@/components/ui";
import { apiFetch } from "@/lib/api/client";
import { ApiError } from "@/lib/api/error";
import { formatMoney } from "@/lib/format";
import { getStripe } from "@/lib/payments/stripe";
import type { BookingPolicies, BookingType, Payment } from "@/lib/payments/types";

export interface PaymentStepProps {
  bookingType: BookingType;
  bookingId: string;
  onPaid: () => void;
  onExpired: () => void;
}

type Phase =
  | { name: "loading" }
  | { name: "policies"; policies: BookingPolicies }
  | { name: "card"; payment: Payment }
  | { name: "confirming"; payment: Payment; slow: boolean }
  | { name: "paid"; payment: Payment }
  | { name: "expired" }
  | { name: "error"; message: string; canRetry: boolean };

/** Codes meaning "this booking can no longer be paid". */
const ENDED = new Set(["HOLD_EXPIRED", "BOOKING_NOT_PAYABLE"]);
const POLL_MS = 1500;
const SLOW_AFTER_MS = 20_000;

export function PaymentStep({ bookingType, bookingId, onPaid, onExpired }: PaymentStepProps) {
  const [phase, setPhase] = useState<Phase>({ name: "loading" });
  const [attempt, setAttempt] = useState(0);
  const stripePromise = useMemo(() => getStripe(), []);
  // Callbacks from the parent may change identity on every render.
  const onPaidRef = useRef(onPaid);
  const onExpiredRef = useRef(onExpired);
  useEffect(() => {
    onPaidRef.current = onPaid;
    onExpiredRef.current = onExpired;
  });

  const fail = useCallback((e: unknown) => {
    if (e instanceof ApiError && ENDED.has(e.code)) {
      setPhase({ name: "expired" });
      onExpiredRef.current();
      return;
    }
    setPhase({
      name: "error",
      message: e instanceof ApiError ? e.message : "Something went wrong. Please try again.",
      canRetry: !(e instanceof ApiError && e.code === "PAYMENT_ALREADY_EXISTS"),
    });
  }, []);

  /** Step 2: create (or resume) the payment and open the card form. */
  const startPayment = useCallback(async () => {
    setPhase({ name: "loading" });
    try {
      const payment = await apiFetch<Payment>("/payments", {
        method: "POST",
        body: { bookingType, bookingId },
      });
      setPhase({ name: "card", payment });
    } catch (e) {
      fail(e);
    }
  }, [bookingType, bookingId, fail]);

  // Step 1: load the policies (again after "Try again").
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const policies = await apiFetch<BookingPolicies>(`/bookings/${bookingType}/${bookingId}/policies`);
        if (!active) return;
        if (policies.accepted) await startPayment();
        else setPhase({ name: "policies", policies });
      } catch (e) {
        if (active) fail(e);
      }
    })();
    return () => {
      active = false;
    };
  }, [bookingType, bookingId, attempt, startPayment, fail]);

  // Step 4: wait until the webhook has marked the payment as succeeded.
  const confirmingId = phase.name === "confirming" ? phase.payment.id : null;
  useEffect(() => {
    if (!confirmingId) return;
    const started = Date.now();
    let timer: ReturnType<typeof setTimeout>;
    let active = true;
    const check = async () => {
      try {
        const p = await apiFetch<Payment>(`/payments/${confirmingId}`);
        if (!active) return;
        if (p.status === "succeeded") {
          setPhase({ name: "paid", payment: p });
          onPaidRef.current();
          return;
        }
        if (p.status === "cancelled") {
          setPhase({ name: "expired" });
          onExpiredRef.current();
          return;
        }
        if (Date.now() - started > SLOW_AFTER_MS) {
          setPhase((ph) => (ph.name === "confirming" && !ph.slow ? { ...ph, slow: true } : ph));
        }
      } catch {
        // A network blip while polling: keep trying.
      }
      if (active) timer = setTimeout(check, POLL_MS);
    };
    timer = setTimeout(check, POLL_MS);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [confirmingId]);

  if (!stripePromise) {
    return (
      <Alert tone="error" title="Payments are not set up">
        The Stripe publishable key is missing. Add <code>NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY</code> to{" "}
        <code>frontend/.env.local</code> and restart the frontend.
      </Alert>
    );
  }

  switch (phase.name) {
    case "loading":
      return <LoadingState label="Preparing payment..." />;
    case "policies":
      return <PoliciesStep policies={phase.policies} onAccepted={startPayment} onError={fail} />;
    case "card":
      return (
        <div className="space-y-4">
          <HoldCountdown
            until={phase.payment.holdExpiresAt}
            onEnd={() => {
              setPhase({ name: "expired" });
              onExpiredRef.current();
            }}
          />
          <Elements
            stripe={stripePromise}
            options={{ clientSecret: phase.payment.clientSecret, appearance: stripeAppearance() }}
          >
            <CardForm
              payment={phase.payment}
              onSubmitted={() => setPhase({ name: "confirming", payment: phase.payment, slow: false })}
            />
          </Elements>
        </div>
      );
    case "confirming":
      return (
        <div className="space-y-3">
          <LoadingState label="Payment sent. Confirming your booking..." />
          {phase.slow && (
            <Alert tone="info">
              This is taking longer than usual. Your payment is safe: if the booking is confirmed, you will find it under
              My bookings and receive a notification.
            </Alert>
          )}
        </div>
      );
    case "paid":
      return (
        <Alert tone="success" title="Payment successful">
          {formatMoney(phase.payment.amount, phase.payment.currency)} paid. Your booking is confirmed.
        </Alert>
      );
    case "expired":
      return (
        <Alert tone="warning" title="The hold has ended">
          This booking was held for 10 minutes and can no longer be paid. Please start the booking again. If you were
          charged, the amount is refunded automatically.
        </Alert>
      );
    case "error":
      return (
        <div className="space-y-3">
          <Alert tone="error" title="Payment could not continue">
            {phase.message}
          </Alert>
          {phase.canRetry && (
            <Button variant="secondary" onClick={() => setAttempt((n) => n + 1)}>
              Try again
            </Button>
          )}
        </div>
      );
  }
}

/** PAY-02: show the policies and record the acceptance before any payment. */
function PoliciesStep({
  policies,
  onAccepted,
  onError,
}: {
  policies: BookingPolicies;
  onAccepted: () => void;
  onError: (e: unknown) => void;
}) {
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const start = policies.bookingType === "flight" ? "departure" : "check-in";

  const accept = async () => {
    if (!checked) {
      setError("Please accept the policies to continue");
      return;
    }
    setBusy(true);
    try {
      await apiFetch(`/bookings/${policies.bookingType}/${policies.bookingId}/accept-policies`, {
        method: "POST",
        body: { accepted: true },
      });
      onAccepted();
    } catch (e) {
      setBusy(false);
      onError(e);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-[var(--radius-card)] border border-line bg-surface p-4 text-sm text-ink-700">
        <h3 className="mb-2 font-semibold text-ink-900">Before you pay</h3>
        <CancellationRules tiers={policies.cancellationTiers} start={start} />
        {policies.baggagePolicy && (
          <p className="mt-3">
            <span className="font-medium text-ink-900">Baggage: </span>
            {policies.baggagePolicy.freeBags} free bag(s) of up to {policies.baggagePolicy.maxWeightKgPerBag} kg each.
            {policies.baggagePolicy.maxExtraBags > 0 &&
              ` Up to ${policies.baggagePolicy.maxExtraBags} extra bag(s) at ${formatMoney(policies.baggagePolicy.extraBagPrice)} each.`}
          </p>
        )}
        {(policies.checkInTime || policies.checkOutTime) && (
          <p className="mt-3">
            <span className="font-medium text-ink-900">Check-in / check-out: </span>
            {policies.checkInTime ?? "-"} / {policies.checkOutTime ?? "-"}
          </p>
        )}
      </div>
      <CheckboxField
        label="I have read and accept these policies"
        checked={checked}
        onChange={(e) => {
          setChecked(e.target.checked);
          setError(undefined);
        }}
        error={error}
      />
      <Button onClick={accept} loading={busy}>
        Accept and continue to payment
      </Button>
    </div>
  );
}

/** FLT-09 / HTL-10: the highest threshold not exceeding the days left applies. */
function CancellationRules({ tiers, start }: { tiers: BookingPolicies["cancellationTiers"]; start: string }) {
  if (!tiers.length) return <p>Cancellation: no refund.</p>;
  const sorted = [...tiers].sort((a, b) => b.daysBefore - a.daysBefore);
  const lowest = sorted[sorted.length - 1].daysBefore;
  return (
    <div>
      <p className="font-medium text-ink-900">If you cancel:</p>
      <ul className="mt-1 list-disc space-y-0.5 pl-5">
        {sorted.map((t) => (
          <li key={t.daysBefore}>
            {t.daysBefore === 0 ? `Up to the ${start}` : `${t.daysBefore} or more days before ${start}`}:{" "}
            {t.refundPercentage}% refund
          </li>
        ))}
        {lowest > 0 && (
          <li>
            Less than {lowest} day{lowest === 1 ? "" : "s"} before {start}: no refund
          </li>
        )}
      </ul>
    </div>
  );
}

/** The card form, inside <Elements>. */
function CardForm({ payment, onSubmitted }: { payment: Payment; onSubmitted: () => void }) {
  const stripe = useStripe();
  const elements = useElements();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const pay = async () => {
    if (!stripe || !elements) return;
    setBusy(true);
    setError(undefined);
    // No redirect: the backend only allows card-type payments (no bank redirects).
    const result = await stripe.confirmPayment({ elements, redirect: "if_required" });
    if (result.error) {
      // Declined card, wrong number, ...: the user may fix it and try again (PAY-01).
      setError(result.error.message ?? "The payment failed. Please check your card and try again.");
      setBusy(false);
      return;
    }
    onSubmitted();
  };

  return (
    <div className="space-y-4">
      <PaymentElement />
      {error && <Alert tone="error">{error}</Alert>}
      <Button onClick={pay} loading={busy} disabled={!stripe || !elements} className="w-full sm:w-auto">
        Pay {formatMoney(payment.amount, payment.currency)}
      </Button>
      <p className="text-xs text-ink-500">
        Your card details go directly to Stripe and are never stored by us. Test mode: use card 4242 4242 4242 4242, any
        future date and any CVC.
      </p>
    </div>
  );
}

/** Time left on the 10-minute hold (FLT-22 / HTL-18). */
function HoldCountdown({ until, onEnd }: { until: string; onEnd: () => void }) {
  const end = useMemo(() => new Date(until).getTime(), [until]);
  const [now, setNow] = useState(() => Date.now());
  const onEndRef = useRef(onEnd);
  useEffect(() => {
    onEndRef.current = onEnd;
  });
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, Math.floor((end - now) / 1000));
  useEffect(() => {
    if (left === 0) onEndRef.current();
  }, [left]);
  const mm = String(Math.floor(left / 60)).padStart(2, "0");
  const ss = String(left % 60).padStart(2, "0");
  return (
    <Alert tone={left < 120 ? "warning" : "info"}>
      Your booking is held for{" "}
      <span className="font-semibold tabular-nums" aria-live="polite">
        {mm}:{ss}
      </span>
      . Pay before the time runs out.
    </Alert>
  );
}

/** Stripe's form in the app's colours, read from the theme tokens in globals.css (GEN-17). */
function stripeAppearance(): Appearance {
  if (typeof window === "undefined") return { theme: "stripe" };
  const css = getComputedStyle(document.documentElement);
  const v = (name: string) => css.getPropertyValue(name).trim() || undefined;
  return {
    theme: "stripe",
    variables: {
      colorPrimary: v("--color-brand-600"),
      colorText: v("--color-ink-900"),
      colorDanger: v("--color-danger-600"),
      borderRadius: "8px",
    },
  };
}
