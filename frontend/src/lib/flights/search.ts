import { CABIN_CLASSES } from "./search-types";
import type { FlightSearchErrors, FlightSearchQuery, FlightSearchValues, SearchAirport } from "./search-types";

const defaults: FlightSearchValues = {
  tripType: "one-way", departureAirport: "", arrivalAirport: "", departureDate: "", returnDate: "",
  adults: "1", children: "0", infants: "0", cabinClass: "", minPrice: "", maxPrice: "", sortBy: "price", sortOrder: "asc",
};
export function airportToday(timeZone: string, now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const part = (name: string) => parts.find((p) => p.type === name)!.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}
function calendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value;
}
/** GEN-02/13: validate URL input; the backend still enforces all business rules. */
export function parseFlightSearch(params: Record<string, string | string[] | undefined>, airports: SearchAirport[], now = new Date()) {
  const values = { ...defaults };
  const errors: FlightSearchErrors = {};
  const keys = [...Object.keys(defaults), "currency", "page"];
  const attempted = keys.some((key) => params[key] !== undefined);
  const read = (key: string, fallback = "") => {
    const raw = params[key];
    if (Array.isArray(raw)) errors[key] = "Use this search parameter only once.";
    return (Array.isArray(raw) ? raw[0] : raw)?.trim() ?? fallback;
  };
  for (const key of Object.keys(defaults) as (keyof FlightSearchValues)[]) values[key] = read(key, defaults[key]);
  const currency = read("currency", "EGP");
  const pageText = read("page", "1");
  if (!attempted) return { values, errors, attempted, query: null };
  const error = (key: string, message: string) => { errors[key] ??= message; };
  // FLT-02/11: official distinct airports and an origin-local travel date.
  const origin = airports.find((a) => a.iataCode === values.departureAirport);
  const destination = airports.find((a) => a.iataCode === values.arrivalAirport);
  if (!origin) error("departureAirport", "Choose a departure airport from the official list.");
  if (!destination) error("arrivalAirport", "Choose an arrival airport from the official list.");
  if (origin && destination && origin.iataCode === destination.iataCode) error("arrivalAirport", "Departure and arrival airports must differ.");
  const validDeparture = calendarDate(values.departureDate);
  if (!validDeparture) error("departureDate", "Enter a valid departure date.");
  else if (origin && values.departureDate < airportToday(origin.timeZone, now)) error("departureDate", "Departure date cannot be in the past at the departure airport.");
  // FLT-12: the return date is local to the return origin; calendar ordering matches the API.
  if (!["one-way", "round-trip"].includes(values.tripType)) error("tripType", "Choose one-way or round-trip.");
  if (values.tripType === "round-trip") {
    if (!calendarDate(values.returnDate)) error("returnDate", "Enter a valid return date for a round trip.");
    else if (validDeparture && values.returnDate < values.departureDate) error("returnDate", "Return date cannot be before departure date.");
  } else if (values.returnDate) error("returnDate", "A return date requires a round-trip search.");
  const integer = (text: string, key: string, min: number) => {
    const number = Number(text);
    if (!/^\d+$/.test(text) || !Number.isSafeInteger(number) || number < min) error(key, `Enter a whole number of ${min} or more.`);
    return number;
  };
  const adults = integer(values.adults, "adults", 1);
  const children = integer(values.children, "children", 0);
  const infants = integer(values.infants, "infants", 0);
  if (infants > adults) error("infants", "Infants cannot exceed adults.");
  // Existing booking route + BookingRequestDto allow at most 9 travellers, including infants.
  if (!Number.isSafeInteger(adults + children + infants) || adults + children + infants > 9) error("adults", "The booking flow supports at most 9 travellers, including infants.");
  if (values.cabinClass && !CABIN_CLASSES.some((c) => c === values.cabinClass)) error("cabinClass", "Choose a supported cabin class.");
  const price = (text: string, key: string) => {
    if (!text) return undefined;
    const number = Number(text);
    if (!/^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text) || !Number.isFinite(number) || number < 0) error(key, "Enter a finite price of zero or more.");
    return number;
  };
  // FLT-15 / PAY-04: inclusive EGP cabin fare per seated passenger, not the party quote.
  const minPrice = price(values.minPrice, "minPrice"), maxPrice = price(values.maxPrice, "maxPrice");
  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) error("minPrice", "Minimum price must not exceed maximum price.");
  if (!["price", "duration", "departureTime"].includes(values.sortBy)) error("sortBy", "Choose price, duration or departure time.");
  if (!["asc", "desc"].includes(values.sortOrder)) error("sortOrder", "Choose ascending or descending order.");
  if (currency !== "EGP") error("currency", "Flight prices use EGP.");
  const page = integer(pageText, "page", 1);
  // GEN-05: match safe backend offsets and its fixed 10-item page size.
  if (!Number.isSafeInteger((page - 1) * 10)) error("page", "Choose a smaller page number.");
  const query: FlightSearchQuery | null = Object.keys(errors).length ? null : {
    departureAirport: values.departureAirport, arrivalAirport: values.arrivalAirport, departureDate: values.departureDate,
    tripType: values.tripType as FlightSearchQuery["tripType"],
    ...(values.tripType === "round-trip" ? { returnDate: values.returnDate } : {}), adults, children, infants,
    ...(values.cabinClass ? { cabinClass: values.cabinClass as FlightSearchQuery["cabinClass"] } : {}),
    ...(minPrice !== undefined ? { minPrice } : {}), ...(maxPrice !== undefined ? { maxPrice } : {}),
    sortBy: values.sortBy as FlightSearchQuery["sortBy"], sortOrder: values.sortOrder as FlightSearchQuery["sortOrder"], currency: "EGP", page,
  };
  return { values, errors, attempted, query };
}
