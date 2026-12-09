import { routes } from "@/lib/routes";

/** My page URLs. The agreed ones come from routes.ts; the booking detail page has no helper there yet. */
export const flightLinks = {
  search: routes.flights,
  myBookings: (group?: string) => (group ? `${routes.myFlightBookings}?group=${group}` : routes.myFlightBookings),
  booking: (id: string) => `${routes.myFlightBookings}/${id}`,
  moderatorBookings: routes.airlineFlightBookings,
};