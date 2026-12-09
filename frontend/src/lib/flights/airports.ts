import reference from "@/app/itineraries/(mine)/_components/reference-data.json";
import type { SearchAirport } from "./search-types";

// FLT-02 / GEN-12: use the existing official snapshot; never duplicate the dataset.
export const searchAirports: SearchAirport[] = reference.Airports.map((airport) => ({
  iataCode: airport.iata_code, name: airport.name, cityId: airport.city_id,
  countryCode: airport.country_code, timeZone: airport.time_zone,
}));
export function airportLabel(airport: SearchAirport): string {
  const city = reference.Cities.find((item) => item.city_id === airport.cityId)?.name ?? airport.cityId;
  const country = reference.Countries.find((item) => item.code === airport.countryCode)?.name ?? airport.countryCode;
  return `${airport.name} (${airport.iataCode}) - ${city}, ${country}`;
}
