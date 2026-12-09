import { describe, expect, it } from 'vitest';
import {
  ageOn,
  baggageRules,
  checkComposition,
  localDate,
  passengerTypeFor,
  priceTrip,
} from './trip-rules.js';

describe('passenger types (FLT-12(b))', () => {
  it('adult 12+, child 2-11, infant under 2', () => {
    expect(passengerTypeFor(12)).toBe('adult');
    expect(passengerTypeFor(40)).toBe('adult');
    expect(passengerTypeFor(11)).toBe('child');
    expect(passengerTypeFor(2)).toBe('child');
    expect(passengerTypeFor(1)).toBe('infant');
    expect(passengerTypeFor(0)).toBe('infant');
  });

  it('counts the age on the travel date, birthday included', () => {
    const dob = new Date('2014-06-15T00:00:00Z');
    expect(ageOn(dob, '2026-06-14')).toBe(11); // the day before the 12th birthday: child
    expect(ageOn(dob, '2026-06-15')).toBe(12); // on the birthday: adult
    expect(ageOn(new Date('2024-12-31T00:00:00Z'), '2026-12-30')).toBe(1); // still an infant
  });

  it("uses the departure airport's local date (GEN-06)", () => {
    const departure = new Date('2026-12-31T23:30:00Z');
    expect(localDate(departure)).toBe('2026-12-31'); // UTC when the zone is unknown
    expect(localDate(departure, 'Africa/Cairo')).toBe('2027-01-01'); // UTC+2
  });
});

describe('booking composition (FLT-12(b))', () => {
  it('needs at least one adult', () => {
    expect(checkComposition(['child', 'infant'])).toMatch(/at least one adult/);
    expect(checkComposition(['adult', 'child'])).toBeNull();
  });

  it('allows no more infants than adults', () => {
    expect(checkComposition(['adult', 'infant'])).toBeNull();
    expect(checkComposition(['adult', 'infant', 'infant'])).toMatch(/more infants/);
    expect(checkComposition(['adult', 'adult', 'infant', 'infant'])).toBeNull();
  });
});

describe('trip price (FLT-12, FLT-19)', () => {
  it('infants pay 10% of the fare; adults and children pay it in full', () => {
    const r = priceTrip(
      [
        { type: 'adult' as const, baggageFee: 0 },
        { type: 'child' as const, baggageFee: 0 },
        { type: 'infant' as const, baggageFee: 0 },
      ],
      1000,
    );
    expect(r.passengers.map((p) => p.fare)).toEqual([1000, 1000, 100]);
    expect(r.fareTotal).toBe(2100);
    expect(r.totalAmount).toBe(2100);
  });

  it('a round trip charges both flights, plus baggage', () => {
    const r = priceTrip(
      [
        { type: 'adult' as const, baggageFee: 150 },
        { type: 'infant' as const, baggageFee: 0 },
      ],
      1000,
      800,
    );
    expect(r.passengers.map((p) => p.fare)).toEqual([1800, 180]);
    expect(r.baggageTotal).toBe(150);
    expect(r.totalAmount).toBe(2130);
  });
});

describe('extra baggage over a round trip (FLT-08)', () => {
  it('adds the price per airline and keeps the smallest limit', () => {
    expect(
      baggageRules([
        { extraBagPrice: 100, maxExtraBags: 3 },
        { extraBagPrice: 50, maxExtraBags: 2 },
      ]),
    ).toEqual({ price: 150, max: 2 });
  });

  it('no extra bags when one airline sells none', () => {
    expect(
      baggageRules([{ extraBagPrice: 100, maxExtraBags: 3 }, null]),
    ).toEqual({ price: 100, max: 0 });
  });
});
