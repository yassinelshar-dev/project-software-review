import reference from "@/app/itineraries/(mine)/_components/reference-data.json";
import type { HotelDestinations } from "./types";

// GEN-12: reuse the existing official snapshot unchanged; do not maintain another dataset.
export const hotelDestinations: HotelDestinations = {
  countries: reference.Countries,
  cities: reference.Cities,
};

export function hotelLocation(cityId: string, countryCode: string): string {
  const city = hotelDestinations.cities.find((item) => item.city_id === cityId)?.name ?? cityId;
  const country = hotelDestinations.countries.find((item) => item.code === countryCode)?.name ?? countryCode;
  return `${city}, ${country}`;
}
