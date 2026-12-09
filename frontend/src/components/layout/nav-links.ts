import { UserRole } from "@/lib/api/types";
import { routes } from "@/lib/routes";

export interface NavLink {
  href: string;
  label: string;
}

/** GEN-14: one menu per role, in the same order everywhere. */
export function navFor(role: UserRole | null): NavLink[] {
  switch (role) {
    case UserRole.ADMIN:
      return [
        { href: routes.admin, label: "Dashboard" },
        { href: "/admin/accounts", label: "Accounts" },
        { href: "/admin/providers", label: "Providers" },
        { href: "/admin/bookings", label: "Bookings" },
        { href: "/admin/reports", label: "Moderation" },
      ];
    case UserRole.AIRLINE_MODERATOR:
      return [
        { href: routes.airlineDashboard, label: "My airline" },
        { href: `${routes.airlineDashboard}/flights`, label: "Flights" },
      ];
    case UserRole.HOTEL_MODERATOR:
      return [
        { href: routes.hotelDashboard, label: "My hotel" },
        { href: `${routes.hotelDashboard}/rooms`, label: "Rooms" },
        { href: `${routes.hotelDashboard}/reservations`, label: "Reservations" },
      ];
    case UserRole.USER:
      return [
        { href: routes.flights, label: "Flights" },
        { href: routes.hotels, label: "Hotels" },
        { href: routes.myItineraries, label: "My trips" },
        { href: routes.myFlightBookings, label: "Bookings" },
        { href: routes.blog, label: "Blog" },
      ];
    default:
      return [
        { href: routes.flights, label: "Flights" },
        { href: routes.hotels, label: "Hotels" },
        { href: routes.publicItineraries, label: "Itineraries" },
        { href: routes.blog, label: "Blog" },
      ];
  }
}

/** Items in the account menu (top right). */
export function accountMenuFor(role: UserRole): NavLink[] {
  const items: NavLink[] = [{ href: routes.account, label: "Profile" }];
  if (role === UserRole.USER) {
    items.push(
      { href: routes.myFlightBookings, label: "Flight bookings" },
      { href: routes.myHotelBookings, label: "Hotel reservations" },
      { href: routes.favourites, label: "Favourites" },
      { href: routes.myPosts, label: "My blog posts" },
    );
  }
  items.push({ href: routes.notifications, label: "Notifications" });
  items.push({ href: routes.accountSecurity, label: "Password & security" });
  return items;
}
