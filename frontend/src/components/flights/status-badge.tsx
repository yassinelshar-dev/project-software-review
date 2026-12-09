import { Badge } from "@/components/ui";
import type { BookingStatus } from "@/lib/flights/types";

const TONE = {
  Confirmed: "success",
  Completed: "neutral",
  Cancelled: "danger",
  Expired: "neutral",
  "Pending Payment": "warning",
} as const satisfies Record<BookingStatus, "success" | "neutral" | "danger" | "warning">;

export function StatusBadge({ status }: { status: BookingStatus }) {
  return <Badge tone={TONE[status]}>{status}</Badge>;
}