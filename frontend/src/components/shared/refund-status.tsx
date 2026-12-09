"use client";

/**
 * <RefundStatus refundId /> (PAY-03). Owner: Youssef Khafagy.
 * Shows a refund on a booking's detail page: amount, the tier that applied,
 * and the status Pending / Refunded / Failed. Bookings carry refundId once a
 * cancellation produced a refund (none for a 0% cancellation).
 */
import { useEffect, useState } from "react";
import { Badge, Spinner } from "@/components/ui";
import { apiFetch } from "@/lib/api/client";
import { formatDate, formatMoney } from "@/lib/format";
import type { Refund } from "@/lib/payments/types";

const TONE = { Pending: "warning", Refunded: "success", Failed: "danger" } as const;

export function RefundStatus({ refundId }: { refundId: string }) {
  const [refund, setRefund] = useState<Refund | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    apiFetch<Refund>(`/refunds/${refundId}`)
      .then((r) => active && setRefund(r))
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [refundId]);

  if (failed) return <p className="text-sm text-ink-500">Refund details are not available right now.</p>;
  if (!refund) return <Spinner />;
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm text-ink-700">
      <span className="font-medium text-ink-900">Refund: {formatMoney(refund.amount, refund.currency)}</span>
      <Badge tone={TONE[refund.statusLabel]}>{refund.statusLabel}</Badge>
      <span>
        ({refund.refundPercentage}%
        {refund.daysBeforeStart !== null && `, cancelled ${refund.daysBeforeStart} day(s) before`}, {formatDate(refund.createdAt)})
      </span>
    </div>
  );
}
