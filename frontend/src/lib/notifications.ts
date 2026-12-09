/**
 * In-app notifications (GEN-01, Mohamed Hashad). Mirrors the backend's
 * NotificationResponseDto from GET /api/notifications.
 */
import { routes } from "@/lib/routes";

export interface AppNotification {
  _id: string;
  type: string;
  title: string;
  message: string;
  /** Ids the page can link to, e.g. { bookingType: "hotel", bookingId }. */
  data: Record<string, unknown> | null;
  readAt: string | null;
  createdAt: string;
}

/** Where a notification leads, if anywhere. */
export function notificationHref(n: Pick<AppNotification, "data">): string | null {
  const type = n.data?.bookingType;
  if (type === "hotel") return routes.myHotelBookings;
  if (type === "flight") return routes.myFlightBookings;
  return null;
}

/** Fired after the notifications page changes read state, so the header bell refreshes. */
export const NOTIFICATIONS_CHANGED = "notifications:changed";
export function announceNotificationsChanged() {
  window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));
}
