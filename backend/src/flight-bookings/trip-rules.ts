import { round2 } from './flight-bookings.utils.js';

/** FLT-12(b): adult 12+, child 2-11, infant under 2. */
export const PASSENGER_TYPES = ['adult', 'child', 'infant'] as const;
export type PassengerType = (typeof PASSENGER_TYPES)[number];

/** FLT-12(b): infants pay 10% of the fare and occupy no seat. */
export const INFANT_FARE_RATE = 0.1;
export const MAX_PASSENGERS = 9;

/** The calendar date (YYYY-MM-DD) of an instant in a time zone; UTC when the zone is unknown (GEN-06). */
export function localDate(date: Date, timeZone?: string): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: timeZone ?? 'UTC',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** Whole years between a date of birth (stored as UTC midnight) and a travel date (YYYY-MM-DD). */
export function ageOn(dateOfBirth: Date, ymd: string): number {
  const [y, m, d] = ymd.split('-').map(Number);
  let age = y - dateOfBirth.getUTCFullYear();
  const month = dateOfBirth.getUTCMonth() + 1;
  if (m < month || (m === month && d < dateOfBirth.getUTCDate())) age -= 1;
  return age;
}

export function passengerTypeFor(age: number): PassengerType {
  if (age >= 12) return 'adult';
  if (age >= 2) return 'child';
  return 'infant';
}

/** FLT-12(b): at least one adult and no more infants than adults. Returns an error message or null. */
export function checkComposition(types: PassengerType[]): string | null {
  const adults = types.filter((t) => t === 'adult').length;
  const infants = types.filter((t) => t === 'infant').length;
  if (adults < 1) return 'Each booking needs at least one adult (age 12 or older on the travel date)';
  if (infants > adults) return 'There cannot be more infants (under 2) than adults in one booking';
  return null;
}

export interface PricedInput {
  type: PassengerType;
  baggageFee: number;
}

/**
 * FLT-12(b) + FLT-19: adults and children pay the cabin fare of every segment, infants pay 10% of it;
 * the baggage fee is added. All prices come from the server (PAY-04).
 */
export function priceTrip<T extends PricedInput>(passengers: T[], outboundFare: number, returnFare = 0) {
  const fullFare = outboundFare + returnFare;
  const priced = passengers.map((p) =>
    Object.assign({}, p, { fare: round2(p.type === 'infant' ? fullFare * INFANT_FARE_RATE : fullFare) }),
  );
  const fareTotal = round2(priced.reduce((sum, p) => sum + p.fare, 0));
  const baggageTotal = round2(passengers.reduce((sum, p) => sum + p.baggageFee, 0));
  return { passengers: priced, fareTotal, baggageTotal, totalAmount: round2(fareTotal + baggageTotal) };
}

/**
 * FLT-08: extra bags apply to every flight of the trip. The price per extra bag is the sum over the
 * airlines involved; the maximum is the smallest limit (0 when an airline sells no extra bags).
 */
export function baggageRules(
  policies: ({ extraBagPrice?: number | null; maxExtraBags?: number | null } | null | undefined)[],
): { price: number; max: number } {
  const price = round2(policies.reduce((sum, p) => sum + (p?.extraBagPrice ?? 0), 0));
  const max = Math.min(...policies.map((p) => (p?.extraBagPrice ? (p.maxExtraBags ?? 0) : 0)));
  return { price, max };
}
