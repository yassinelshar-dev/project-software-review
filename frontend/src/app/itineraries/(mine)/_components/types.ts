import type { Paginated } from "@/lib/api/types";

export interface ItinerarySummary {
  id: string;
  title: string;
  countries: string[];
  startDate: string;
  endDate: string | null;
  dayCount: number;
  visibility: "private" | "public";
  updatedAt: string;
  clonedFrom: {
    itineraryId: string;
    authorId: string;
    authorName?: string;
  } | null;
}
export interface Activity {
  id: string;
  dayId: string;
  name: string;
  description: string;
  time: string | null;
  cost: number | null;
  currency: string | null;
  images: { imageId: string; url: string }[];
}
export interface BudgetEntry {
  id: string;
  dayId: string;
  category: string;
  amount: number;
  currency: string;
  note: string;
}
export interface TransportCost {
  id: string;
  dayId: string;
  mode: string;
  fromCityId: string;
  toCityId: string;
  amount: number;
  currency: string;
}
export interface LinkedBooking {
  id: string;
  dayId: string;
  bookingType: "flight" | "hotel";
  bookingId: string;
  status: string;
  amount: number;
  currency: string;
  countsInBudget: boolean;
}
export interface ItineraryDay {
  id: string;
  dayNumber: number;
  date: string;
  cityId: string;
  notes: string;
  activities: Activity[];
  budgetEntries: BudgetEntry[];
  transportCosts: TransportCost[];
  linkedBookings: LinkedBooking[];
}
export interface CityGroup {
  cityId: string;
  firstDayNumber: number;
  lastDayNumber: number;
  dayCount: number;
  startDate: string;
  endDate: string;
}
export interface ItineraryDetail extends ItinerarySummary {
  days: ItineraryDay[];
  groups: CityGroup[];
}
export interface BudgetSummary {
  currency: string;
  rateDate: string | null;
  ratesAreLatest: boolean;
  total: number;
  byCategory: Record<string, number>;
  byDay: {
    dayNumber: number;
    date: string;
    cityId: string;
    total: number;
    byCategory: Record<string, number>;
  }[];
  byGroup: {
    cityId: string;
    firstDayNumber: number;
    lastDayNumber: number;
    dayCount: number;
    subtotal: number;
  }[];
}
export interface HotelSuggestions {
  checkInDate: string;
  checkOutDate: string;
  results: Paginated<{
    _id: string;
    name: string;
    pricePerNight: number;
    currency: string;
    availableRoomCount: number;
  }>;
}
export interface FlightOption {
  flightId: string;
  cabinId: string;
  flightNumber: string;
  cabinClass: string;
  origin: { iataCode: string; timeZone: string };
  destination: { iataCode: string; timeZone: string };
  departureTime: string;
  arrivalTime: string;
  totalPrice: number;
  currency: string;
}
export interface FlightSuggestions {
  results: {
    tripType: string;
    passengers: { seatsRequired: number };
    outbound: Paginated<FlightOption>;
    return?: Paginated<FlightOption>;
  };
}
