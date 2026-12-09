/** Public GET /flights/:id. Separate from the booking module's snapshot types. */
export interface FlightAirport {
  _id: string;
  iataCode: string;
  name: string;
  cityId: string;
  countryCode: string;
  timeZone: string;
}

export interface FlightCabin {
  _id: string;
  cabinClass: string;
  price: number;
  seatsRemaining?: number;
  freeBaggage?: number;
  maxBagWeightKg?: number;
}

export interface FlightDetails {
  _id: string;
  flightNumber: string;
  departureTime: string;
  arrivalTime: string;
  departureLocal: string;
  arrivalLocal: string;
  durationMinutes: number;
  status: "Scheduled" | "Cancelled" | "Departed";
  airline: { _id: string; name: string; code: string; logoUrl?: string | null; currency: string };
  origin: FlightAirport;
  destination: FlightAirport;
  cabins: FlightCabin[];
  policy?: {
    extraBagPrice?: number | null;
    maxExtraBags?: number;
    cancellationTiers?: { daysBefore: number; refundPercentage: number }[];
  } | null;
}
