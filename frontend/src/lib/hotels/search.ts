import type { HotelDestinations, HotelSearchErrors, HotelSearchQuery, HotelSearchValues } from "./types";

export type HotelSearchParams = Record<string, string | string[] | undefined>;

const defaults: HotelSearchValues = {
  cityId: "",
  countryCode: "",
  checkInDate: "",
  checkOutDate: "",
  guests: "2",
  rooms: "1",
  minPrice: "",
  maxPrice: "",
  minRating: "",
  sortBy: "price",
  sortOrder: "asc",
};

function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value;
}

/** GEN-02/13: validate URL input for feedback; the backend remains authoritative. */
export function parseHotelSearch(params: HotelSearchParams, destinations: HotelDestinations, today = new Date().toISOString().slice(0, 10)) {
  const values = { ...defaults };
  const errors: HotelSearchErrors = {};
  const keys = [...Object.keys(defaults), "page", "currency"];
  const attempted = keys.some((key) => params[key] !== undefined);
  const read = (key: string, fallback = "") => {
    const raw = params[key];
    if (Array.isArray(raw)) errors[key] = "Use this search parameter only once.";
    return (Array.isArray(raw) ? raw[0] : raw)?.trim() ?? fallback;
  };
  for (const key of Object.keys(values) as (keyof HotelSearchValues)[]) values[key] = read(key, defaults[key]);
  const pageText = read("page", "1");
  const currency = read("currency", "EGP");
  if (!attempted) return { attempted, values, errors, query: null };

  const error = (key: string, message: string) => { errors[key] ??= message; };
  // HTL-11: official city/country, compatible when both are supplied.
  const city = destinations.cities.find((item) => item.city_id === values.cityId);
  if (!values.cityId && !values.countryCode) error("cityId", "Choose a city or a country.");
  if (values.cityId && !city) error("cityId", "Choose a city from the official list.");
  if (values.countryCode && !destinations.countries.some((item) => item.code === values.countryCode)) {
    error("countryCode", "Choose a country from the official list.");
  }
  if (city && values.countryCode && city.country_code !== values.countryCode) {
    error("cityId", "This city does not belong to the selected country.");
  }

  const validIn = isCalendarDate(values.checkInDate);
  const validOut = isCalendarDate(values.checkOutDate);
  if (!validIn) error("checkInDate", "Enter a valid check-in date.");
  else if (values.checkInDate < today) error("checkInDate", "Check-in cannot be in the past (UTC today).");
  if (!validOut) error("checkOutDate", "Enter a valid check-out date.");
  else if (validIn && values.checkOutDate <= values.checkInDate) error("checkOutDate", "Check-out must be after check-in.");

  const positiveInteger = (text: string, key: string, label: string) => {
    const number = Number(text);
    if (!/^\d+$/.test(text) || !Number.isSafeInteger(number) || number < 1) error(key, `${label} must be a positive whole number.`);
    return number;
  };
  const guests = positiveInteger(values.guests, "guests", "Guest count");
  const rooms = positiveInteger(values.rooms, "rooms", "Room count");
  const page = positiveInteger(pageText, "page", "Page");
  // GEN-05: match the backend's safe offset check for its fixed page size of 10.
  if (!Number.isSafeInteger((page - 1) * 10)) error("page", "Choose a smaller page number.");

  const optionalNumber = (text: string, key: string) => {
    if (text === "") return undefined;
    const number = Number(text);
    if (!/^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text) || !Number.isFinite(number) || number < 0) {
      error(key, "Enter a finite number of zero or more.");
    }
    return number;
  };
  // HTL-12: inclusive nightly-price filters; no price calculation or rounding here.
  const minPrice = optionalNumber(values.minPrice, "minPrice");
  const maxPrice = optionalNumber(values.maxPrice, "maxPrice");
  const minRating = optionalNumber(values.minRating, "minRating");
  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) error("minPrice", "Minimum price must not exceed maximum price.");
  if (minRating !== undefined && (minRating < 1 || minRating > 5)) error("minRating", "Minimum guest rating must be between 1 and 5.");
  if (values.sortBy !== "price" && values.sortBy !== "rating") error("sortBy", "Sort by price or guest rating.");
  if (values.sortOrder !== "asc" && values.sortOrder !== "desc") error("sortOrder", "Choose ascending or descending order.");
  // PAY-04: the catalogue uses only the agreed platform currency.
  if (currency !== "EGP") error("currency", "Hotel prices use EGP.");

  const query: HotelSearchQuery | null = Object.keys(errors).length ? null : {
    ...(values.cityId ? { cityId: values.cityId } : {}),
    ...(values.countryCode ? { countryCode: values.countryCode } : {}),
    checkInDate: values.checkInDate,
    checkOutDate: values.checkOutDate,
    guests,
    rooms,
    ...(minPrice !== undefined ? { minPrice } : {}),
    ...(maxPrice !== undefined ? { maxPrice } : {}),
    ...(minRating !== undefined ? { minRating } : {}),
    sortBy: values.sortBy as HotelSearchQuery["sortBy"],
    sortOrder: values.sortOrder as HotelSearchQuery["sortOrder"],
    currency: "EGP",
    page,
  };
  return { attempted, values, errors, query };
}
