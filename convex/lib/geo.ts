/**
 * Distances between neighbors, with privacy built in.
 *
 * - A location is the centre of a postal area (US ZIP, UK district like "SW1A", Canadian FSA like "M5V"),
 *   rounded to 0.01 degrees (about 1 km). Never a street address, never raw GPS.
 * - Other people only ever see a rounded distance ("About 3 mi"), never coordinates or the postcode.
 * Shared by Convex (rules) and the Next.js app (labels), so both agree.
 */

export const COUNTRIES = ["US", "GB", "CA"] as const;
export type Country = (typeof COUNTRIES)[number];
export type Units = "mi" | "km";

export const COUNTRY_LABEL: Record<Country, string> = { US: "United States", GB: "United Kingdom", CA: "Canada" };

/** Requests at or beyond this distance get extra rules. */
export const FAR_KM = 50;
/** Far requests: borrower needs this many on-time returns and no open reports... */
export const FAR_MIN_ON_TIME = 3;
/** ...and can borrow for at most this many days. */
export const FAR_MAX_DAYS = 3;

export const KM_PER_MI = 1.609344;

/** Radius choices in the viewer's own units, from 1 km up to 80 km / 50 mi. */
export const RADIUS_CHOICES: Record<Units, number[]> = {
  km: [1, 3, 5, 10, 25, 50, 80],
  mi: [1, 2, 5, 10, 20, 30, 50],
};

/** Rough bounding boxes, to catch typos and nonsense coordinates. */
const BOUNDS: Record<Country, [number, number, number, number]> = {
  // [minLat, maxLat, minLng, maxLng]
  US: [17, 72, -180, -64],
  GB: [49, 61.5, -9, 2.5],
  CA: [41, 84, -142, -52],
};

export function roundCoord(x: number): number {
  return Math.round(x * 100) / 100;
}

export function inCountry(country: Country, lat: number, lng: number): boolean {
  const [a, b, c, d] = BOUNDS[country];
  return lat >= a && lat <= b && lng >= c && lng <= d;
}

export function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * The only distance other people see: under 1 km shows as 0.5, under 10 km to the nearest km,
 * further away to the nearest 5 km. Combined with area-level locations this can't pinpoint anyone.
 */
export function approxKm(km: number): number {
  if (km < 1) return 0.5;
  if (km < 10) return Math.round(km);
  return Math.round(km / 5) * 5;
}

export function defaultUnits(country: Country | null | undefined): Units {
  return country === "CA" ? "km" : "mi";
}

/** "Under 1 mi", "About 3 mi", "About 60 km". */
export function formatDistance(km: number, units: Units): string {
  const value = units === "mi" ? km / KM_PER_MI : km;
  if (value < 1) return `Under 1 ${units}`;
  const rounded = value < 10 ? Math.round(value) : Math.round(value / 5) * 5;
  return `About ${rounded} ${units}`;
}

/** Radius in the viewer's units, converted to km for filtering. */
export function radiusKm(value: number, units: Units): number {
  return units === "mi" ? value * KM_PER_MI : value;
}

/** Far means the rounded distance (what both people see) is 50 km or more. */
export function isFar(km: number | null | undefined): boolean {
  return km != null && km >= FAR_KM;
}

/**
 * Normalizes what someone typed into the key we store tables by, or null if it can't be right.
 * US: 12345 or 12345-6789 -> "12345". UK: "sw1a 1aa" or "SW1A" -> "SW1A". Canada: "m5v 2t6" or "M5V" -> "M5V".
 */
export function parsePostcode(country: Country, input: string): string | null {
  const s = input.toUpperCase().replace(/[\s-]+/g, "").slice(0, 12);
  if (country === "US") {
    const m = /^(\d{5})(\d{4})?$/.exec(s);
    return m ? m[1] : null;
  }
  if (country === "CA") {
    const m = /^([ABCEGHJ-NPRSTVXY]\d[A-Z])(\d[A-Z]\d)?$/.exec(s);
    return m ? m[1] : null;
  }
  const full = /^([A-Z]{1,2}\d[A-Z\d]?)(\d[A-Z]{2})$/.exec(s);
  if (full) return full[1];
  return /^[A-Z]{1,2}\d[A-Z\d]?$/.test(s) ? s : null;
}

export const POSTCODE_EXAMPLE: Record<Country, string> = { US: "10001", GB: "SW1A 1AA", CA: "M5V 2T6" };
export const POSTCODE_NAME: Record<Country, string> = { US: "ZIP code", GB: "postcode", CA: "postal code" };
