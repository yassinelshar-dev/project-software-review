import type { Paginated } from "@/lib/api/types";

/** Public catalogue contracts: SearchHotelsQueryDto / HotelSearchItemDto (HTL-11, HTL-12). */
export interface HotelSearchItem {
  _id: string;
  name: string;
  address: string;
  cityId: string;
  countryCode: string;
  currency: string;
  description: string;
  photos: string[];
  amenities: string[];
  starClass: number;
  averageRating: number | null;
  ratingCount: number;
  pricePerNight: number;
  availableRoomCount: number;
  nights: number;
  cheapestQualifyingRoomStayPrice: number;
}

export type HotelSearchResponse = Paginated<HotelSearchItem> & { message?: string };

export type HotelSearchQuery = {
  cityId?: string;
  countryCode?: string;
  checkInDate: string;
  checkOutDate: string;
  guests: number;
  rooms: number;
  minPrice?: number;
  maxPrice?: number;
  minRating?: number;
  sortBy: "price" | "rating";
  sortOrder: "asc" | "desc";
  currency: "EGP";
  page: number;
};

export interface HotelDestinations {
  countries: readonly { code: string; name: string }[];
  cities: readonly { city_id: string; name: string; country_code: string }[];
}

export type HotelSearchValues = Record<
  | "cityId"
  | "countryCode"
  | "checkInDate"
  | "checkOutDate"
  | "guests"
  | "rooms"
  | "minPrice"
  | "maxPrice"
  | "minRating"
  | "sortBy"
  | "sortOrder",
  string
>;

export type HotelSearchErrors = Record<string, string>;
