import { auth } from "@clerk/nextjs/server";
import { z } from "zod";
import { COUNTRIES, POSTCODE_EXAMPLE, POSTCODE_NAME } from "../../../../../convex/lib/geo";
import { findPostcode, nearestArea } from "@/lib/postcodes";

/**
 * Turns a ZIP/postcode, or a rounded "Use my location" point, into the centre of its postal area.
 * - Signed-in users only, rate limited.
 * - The browser rounds GPS to 0.01 degrees (about 1 km) before sending; we round again and only
 *   ever return the area's centre, so exact positions are never stored or echoed back.
 * - Nothing the user sends is logged.
 */

const Input = z.union([
  z.object({ country: z.enum(COUNTRIES), postcode: z.string().trim().min(2).max(12) }),
  z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }),
]);

// Simple per-user limit. Fine for one server; use a shared store (e.g. Redis) when scaled out.
const WINDOW_MS = 60 * 60 * 1000;
const LIMIT = 30;
const hits = new Map<string, number[]>();
function allow(userId: string): boolean {
  const now = Date.now();
  const recent = (hits.get(userId) ?? []).filter((t) => now - t < WINDOW_MS);
  const ok = recent.length < LIMIT;
  if (ok) recent.push(now);
  hits.set(userId, recent);
  return ok;
}

export async function POST(req: Request) {
  const { userId } = await auth();
  if (!userId) return Response.json({ error: "Please sign in." }, { status: 401 });
  if (!allow(userId)) return Response.json({ error: "Too many tries this hour. Please try again later." }, { status: 429 });

  const raw = await req.text();
  if (raw.length > 512) return Response.json({ error: "That request is too large." }, { status: 413 });
  let parsed: z.infer<typeof Input>;
  try {
    parsed = Input.parse(JSON.parse(raw));
  } catch {
    return Response.json({ error: "Please check what you typed." }, { status: 400 });
  }

  const area =
    "postcode" in parsed ? await findPostcode(parsed.country, parsed.postcode) : await nearestArea(parsed.lat, parsed.lng);
  if (!area) {
    const error =
      "postcode" in parsed
        ? `We couldn't find that ${POSTCODE_NAME[parsed.country]}. Try one like ${POSTCODE_EXAMPLE[parsed.country]}.`
        : "We couldn't match your location to an area in the US, UK or Canada. Type your ZIP or postcode instead.";
    return Response.json({ error }, { status: 404 });
  }
  return Response.json(
    { country: area.country, label: area.label, lat: area.lat, lng: area.lng },
    { headers: { "Cache-Control": "no-store" } },
  );
}
