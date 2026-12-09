"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, ConfirmDialog, useToast } from "@/components/ui";
import { apiFetch } from "@/lib/api/client";
import { errorMessage } from "@/lib/api/error";
import { formatMoney } from "@/lib/format";
import { downloadFile } from "@/lib/flights/download";
import type { BookingStatus, RefundPreview } from "@/lib/flights/types";

// Client Component: needs buttons, a dialog and downloads.
export function BookingActions({
  bookingId,
  status,
  departureTime,
  roundTrip,
}: {
  bookingId: string;
  status: BookingStatus;
  /** Departure of the outbound flight: a booking can only be cancelled before it (FLT-26). */
  departureTime: string;
  roundTrip: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [preview, setPreview] = useState<RefundPreview | null>(null);
  const [open, setOpen] = useState(false);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const hasTicket = status === "Confirmed" || status === "Completed";
  const canCancel = status === "Confirmed" && new Date(departureTime) > new Date();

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

  /** FLT-26: show the refund BEFORE asking for confirmation. */
  const startCancel = async () => {
    setLoadingPreview(true);
    try {
      setPreview(await apiFetch<RefundPreview>(`/flight-bookings/${bookingId}/refund-preview`));
      setOpen(true);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setLoadingPreview(false);
    }
  };

  const confirmCancel = async () => {
    setCancelling(true);
    try {
      await apiFetch(`/flight-bookings/${bookingId}/cancel`, { method: "POST", body: { confirm: true } });
      toast.success("Your booking was cancelled");
      setOpen(false);
      router.refresh(); // re-run the server page to show the new status and refund
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setCancelling(false);
    }
  };

  if (!hasTicket && !canCancel) return null;
  return (
    <div className="flex flex-col gap-2 sm:flex-row">
      {hasTicket && (
        <Button onClick={ticket} loading={downloading}>
          Download e-ticket (PDF)
        </Button>
      )}
      {canCancel && (
        <Button variant="danger" onClick={startCancel} loading={loadingPreview}>
          Cancel booking
        </Button>
      )}
      <ConfirmDialog
        open={open}
        tone="danger"
        title={roundTrip ? "Cancel the whole trip?" : "Cancel this booking?"}
        description={
          roundTrip
            ? "Both flights are cancelled together and your seats are released. This cannot be undone."
            : "Your seats are released. This cannot be undone."
        }
        confirmLabel="Yes, cancel booking"
        cancelLabel="Keep booking"
        loading={cancelling}
        onConfirm={confirmCancel}
        onCancel={() => setOpen(false)}
      >
        {preview && (
          <p className="rounded-lg bg-page p-3 text-sm text-ink-700">
            {preview.amount > 0 ? (
              <>
                You will be refunded <span className="font-semibold">{formatMoney(preview.amount, preview.currency)}</span> (
                {preview.refundPercentage}% of the price)
                {preview.daysBeforeStart !== null && `, ${preview.daysBeforeStart} day(s) before departure`}.
              </>
            ) : (
              <>
                Under this airline&apos;s cancellation policy, <span className="font-semibold">no refund</span> applies
                {preview.daysBeforeStart !== null && ` (${preview.daysBeforeStart} day(s) before departure)`}.
              </>
            )}
            {roundTrip && " The refund for a round trip follows the outbound flight's policy."}
          </p>
        )}
      </ConfirmDialog>
    </div>
  );
}
