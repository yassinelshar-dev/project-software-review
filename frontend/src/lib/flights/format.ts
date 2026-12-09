import { formatDateTime } from "@/lib/format";

/** GEN-06: show a UTC instant in the airport's own time zone. */
export function localTime(iso: string, timeZone: string | null): string {
  return timeZone ? formatDateTime(iso, timeZone) : `${formatDateTime(iso, "UTC")} (UTC)`;
}