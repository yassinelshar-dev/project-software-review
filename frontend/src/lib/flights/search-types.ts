import type { PaginationMeta } from "@/lib/api/types";

export const CABIN_CLASSES = ["Economy", "Premium Economy", "Business", "First"] as const;
export type CabinClass = (typeof CABIN_CLASSES)[number];
export interface SearchAirport {
  iataCode: string;
  name: string;
  cityId: string;
  countryCode: string;
  timeZone: string;
}
export type FlightSearchValues = Record<
  "tripType" | "departureAirport" | "arrivalAirport" | "departureDate" | "returnDate" |
  "adults" | "children" | "infants" | "cabinClass" | "minPrice" | "maxPrice" | "sortBy" | "sortOrder", string>;
export type FlightSearchErrors = Record<string, string>;
export type FlightSearchQuery = {
  departureAirport: string;
  arrivalAirport: string;
  departureDate: string;
  tripType: "one-way" | "round-trip";
  returnDate?: string;
  adults: number;
  children: number;
  infants: number;
  cabinClass?: CabinClass;
  minPrice?: number;
  maxPrice?: number;
  currency: "EGP";
  sortBy: "price" | "duration" | "departureTime";
  sortOrder: "asc" | "desc";
  page: number;
};
/** GET /api/flights/search: an option is a flight/cabin pair, not a whole trip. */
export interface FlightOption {
  flightId: string;
  cabinId: string;
  flightNumber: string;
  airline: { _id: string; name: string; code: string; currency: string };
  origin: SearchAirport;
  destination: SearchAirport;
  departureTime: string;
  arrivalTime: string;
  departureLocal: string;
  arrivalLocal: string;
  durationMinutes: number;
  cabinClass: CabinClass;
  seatsRemaining: number;
  price: number;
  totalPrice: number;
  currency: string;
  freeBaggage: number;
  maxBagWeightKg: number;
}
export interface FlightOptionsPage {
  items: FlightOption[];
  meta: PaginationMeta;
  message?: string;
}
export interface FlightSearchResponse {
  tripType: "one-way" | "round-trip";
  passengers: { adults: number; children: number; infants: number; seatsRequired: number };
  outbound: FlightOptionsPage;
  return?: FlightOptionsPage;
}
