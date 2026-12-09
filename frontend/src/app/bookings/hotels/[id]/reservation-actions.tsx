"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { PaymentStep } from "@/components/shared/payment-step";
import { Alert, Button, Card, ConfirmDialog, TextAreaField, useToast } from "@/components/ui";
import { apiFetch } from "@/lib/api/client";
import { ApiError, errorMessage } from "@/lib/api/error";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/format";
import type { HotelReview, RefundPreview } from "@/lib/hotel-bookings";

/** HTL-21: see the refund first (PAY-03), confirm (GEN-03), then cancel the whole reservation. */
export function CancelReservation({ bookingId }: { bookingId: string }) {
  const router = useRouter();
  const toast = useToast();
  const [preview, setPreview] = useState<RefundPreview | null>(null);
  const [loading, setLoading] = useState<"preview" | "cancel" | null>(null);

  async function openPreview() {
    setLoading("preview");
    try {
      setPreview(await apiFetch<RefundPreview>(`/hotel-bookings/${bookingId}/refund-preview`));
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setLoading(null);
    }
  }

  async function cancel() {
    setLoading("cancel");
    try {
      await apiFetch(`/hotel-bookings/${bookingId}/cancel`, { method: "POST", body: { confirm: true } });
      toast.success("Your reservation was cancelled.");
      setPreview(null);
      router.refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setLoading(null);
    }
  }

  return (
    <Card className="p-5">
      <h2 className="text-base font-semibold text-ink-900">Cancel this reservation</h2>
      <p className="mt-1 text-sm text-ink-700">The whole reservation is cancelled. You will see your refund before you confirm.</p>
      <Button variant="danger" className="mt-3" onClick={() => void openPreview()} loading={loading === "preview"}>
        Cancel reservation
      </Button>
      <ConfirmDialog
        open={!!preview}
        tone="danger"
        title="Cancel this reservation?"
        confirmLabel="Yes, cancel it"
        loading={loading === "cancel"}
        onConfirm={() => void cancel()}
        onCancel={() => setPreview(null)}
        description={
          preview &&
          (preview.amount > 0
            ? `You will get back ${formatMoney(preview.amount, preview.currency)} (${preview.refundPercentage}% of the total).`
            : "Under the hotel's cancellation policy, no refund is due for this reservation.")
        }
      />
    </Card>
  );
}

/** A Pending Payment reservation whose 10-minute hold is still running (HTL-18). */
export function ContinuePayment({ bookingId, holdExpiresAt }: { bookingId: string; holdExpiresAt: string }) {
  const router = useRouter();
  const [expired] = useState(() => Date.parse(holdExpiresAt) <= Date.now());
  if (expired) {
    return <Alert tone="warning">The 10-minute hold for this reservation has ended, so it can no longer be paid. Book again to choose rooms.</Alert>;
  }
  return (
    <Card className="p-5">
      <h2 className="mb-3 text-base font-semibold text-ink-900">Complete your payment</h2>
      <PaymentStep bookingType="hotel" bookingId={bookingId} onPaid={() => router.refresh()} onExpired={() => router.refresh()} />
    </Card>
  );
}

/** HTL-23: one rating (1-5) and an optional review (max 1000 characters) per completed stay; edit or delete it later. */
export function ReviewSection({ bookingId, review }: { bookingId: string; review: HotelReview | null }) {
  const router = useRouter();
  const toast = useToast();
  const [editing, setEditing] = useState(!review);
  const [rating, setRating] = useState(review?.rating ?? 0);
  const [comment, setComment] = useState(review?.comment ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  async function save() {
    if (rating < 1) return setErrors({ rating: "Choose a rating from 1 to 5 stars." });
    setBusy(true);
    setErrors({});
    try {
      const body = { rating, ...(comment.trim() ? { comment: comment.trim() } : {}) };
      if (review) await apiFetch(`/reviews/${review.id}`, { method: "PATCH", body });
      else await apiFetch(`/hotel-bookings/${bookingId}/review`, { method: "POST", body });
      toast.success(review ? "Your review was updated." : "Thank you for your review!");
      setEditing(false);
      router.refresh();
    } catch (e) {
      if (e instanceof ApiError) setErrors(e.fieldErrors);
      toast.error(errorMessage(e));
      if (e instanceof ApiError && e.code === "REVIEW_ALREADY_EXISTS") router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!review) return;
    setBusy(true);
    try {
      await apiFetch(`/reviews/${review.id}`, { method: "DELETE" });
      toast.success("Your review was deleted.");
      setConfirmDelete(false);
      setRating(0);
      setComment("");
      setEditing(true);
      router.refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  if (review && !editing) {
    return (
      <Card className="p-5">
        <h2 className="text-base font-semibold text-ink-900">Your review</h2>
        <Stars value={review.rating} className="mt-2" />
        {review.comment && <p className="mt-2 whitespace-pre-line text-sm text-ink-700">{review.comment}</p>}
        {review.reply && (
          <div className="mt-3 rounded-lg bg-page p-3 text-sm">
            <p className="font-medium text-ink-900">Reply from the hotel</p>
            <p className="text-ink-700">{review.reply.body}</p>
          </div>
        )}
        <div className="mt-4 flex gap-2">
          <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
            Edit
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(true)}>
            Delete
          </Button>
        </div>
        <ConfirmDialog
          open={confirmDelete}
          tone="danger"
          title="Delete your review?"
          description="Your rating and review will be removed from the hotel's page."
          confirmLabel="Delete review"
          loading={busy}
          onConfirm={() => void remove()}
          onCancel={() => setConfirmDelete(false)}
        />
      </Card>
    );
  }

  return (
    <Card className="p-5">
      <h2 className="text-base font-semibold text-ink-900">{review ? "Edit your review" : "How was your stay?"}</h2>
      <fieldset className="mt-3">
        <legend className="text-sm font-medium text-ink-900">Your rating</legend>
        <div className="mt-1 flex gap-1" role="radiogroup" aria-describedby={errors.rating ? "rating-error" : undefined}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={rating === n}
              aria-label={`${n} star${n === 1 ? "" : "s"}`}
              onClick={() => setRating(n)}
              className={cn("text-2xl leading-none", n <= rating ? "text-warning-600" : "text-line-strong hover:text-warning-600")}
            >
              ★
            </button>
          ))}
        </div>
        {errors.rating && (
          <p id="rating-error" role="alert" className="mt-1 text-sm text-danger-700">
            {errors.rating}
          </p>
        )}
      </fieldset>
      <TextAreaField
        className="mt-3"
        label="Your review (optional)"
        hint={`${comment.length}/1000`}
        maxLength={1000}
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        error={errors.comment}
      />
      <div className="mt-3 flex gap-2">
        <Button onClick={() => void save()} loading={busy}>
          {review ? "Save changes" : "Submit review"}
        </Button>
        {review && (
          <Button variant="ghost" onClick={() => setEditing(false)} disabled={busy}>
            Cancel
          </Button>
        )}
      </div>
      {!review && <Alert tone="info" className="mt-3">You can review each completed stay once. You can edit or delete it later.</Alert>}
    </Card>
  );
}

function Stars({ value, className }: { value: number; className?: string }) {
  return (
    <p className={cn("text-lg leading-none text-warning-600", className)} aria-label={`${value} out of 5 stars`}>
      {"★".repeat(value)}
      <span className="text-line-strong">{"★".repeat(5 - value)}</span>
    </p>
  );
}
