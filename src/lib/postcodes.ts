import { readFile } from "node:fs/promises";
import path from "node:path";
import { COUNTRIES, haversineKm, parsePostcode, roundCoord, type Country } from "../../convex/lib/geo";

/**
 * Postal-area lookup, on the server only. Data: GeoNames (CC BY 4.0, www.geonames.org),
 * built by scripts/build-geo.py. Each row is the centre of a whole area, never an address.
 */
export type Area = { country: Country; code: string; label: string; lat: number; lng: number };

const cache = new Map<Country, Promise<Area[]>>();

function load(country: Country): Promise<Area[]> {
  let p = cache.get(country);
  if (!p) {
    p = readFile(path.join(process.cwd(), "data", "geo", `${country.toLowerCase()}.tsv`), "utf8").then((text) =>
      text
        .split("\n")
        .filter(Boolean)
        .map((line) => {
          const [code, lat, lng, place] = line.split("\t");
          return { country, code, label: labelFor(code, place), lat: Number(lat), lng: Number(lng) };
        }),
    );
    p.catch(() => cache.delete(country));
    cache.set(country, p);
  }
  return p;
}

/** Shown only to the person themselves, e.g. "Brooklyn, NY 11201", "London SW1A", "Toronto, ON M5V". */
function labelFor(code: string, place: string): string {
  return `${place} ${code}`.slice(0, 60);
}

export async function findPostcode(country: Country, input: string): Promise<Area | null> {
  const key = parsePostcode(country, input);
  if (!key) return null;
  const rows = await load(country);
  return rows.find((r) => r.code === key) ?? null;
}

/** Nearest postal area to a (rounded) point, if one is within maxKm. */
export async function nearestArea(lat: number, lng: number, maxKm = 30): Promise<Area | null> {
  const here = { lat: roundCoord(lat), lng: roundCoord(lng) };
  let best: Area | null = null;
  let bestKm = Infinity;
  for (const c of COUNTRIES) {
    for (const r of await load(c)) {
      // Cheap box check first: 1 degree of latitude is about 111 km.
      if (Math.abs(r.lat - here.lat) > 1 || Math.abs(r.lng - here.lng) > 2) continue;
      const km = haversineKm(here, r);
      if (km < bestKm) {
        bestKm = km;
        best = r;
      }
    }
  }
  return best && bestKm <= maxKm ? best : null;
}
