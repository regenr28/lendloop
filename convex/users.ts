import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { currentUser, requireUser } from "./lib/auth";
import { cleanRequired, cleanText } from "./lib/validate";
import { fail } from "./lib/auth";
import { defaultUnits, inCountry, roundCoord } from "./lib/geo";
import { country, units } from "./schema";

/** Called once after sign-in. Creates the user's row from the verified Clerk identity. */
export const ensure = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return null;
    const existing = await currentUser(ctx);
    if (existing) return existing._id;
    // Store a first name only: the app never needs a full name or an email.
    const first =
      identity.givenName?.trim() || identity.name?.trim().split(/\s+/)[0] || identity.nickname?.trim() || "Neighbor";
    return await ctx.db.insert("users", {
      tokenIdentifier: identity.tokenIdentifier,
      firstName: first.slice(0, 40),
      role: "user", // Never from client input. Admins are granted from the CLI.
      trustedLender: false,
      onTimeReturns: 0,
      lateReturns: 0,
    });
  },
});

export const me = query({
  args: {},
  handler: async (ctx) => {
    const user = await currentUser(ctx);
    if (!user) return null;
    return {
      id: user._id,
      firstName: user.firstName,
      isAdmin: user.role === "admin",
      trustedLender: user.trustedLender,
      onTimeReturns: user.onTimeReturns,
      lateReturns: user.lateReturns,
      area: user.area ?? null,
      memberSince: user._creationTime,
      // Your own area label and country. Coordinates are never sent to the browser.
      location: user.location ? { label: user.location.label, country: user.location.country } : null,
      units: user.units ?? defaultUnits(user.location?.country),
    };
  },
});

/** The rough area borrowers see before a request is approved, e.g. "Near Elm Park". */
export const setArea = mutation({
  args: { area: v.string() },
  handler: async (ctx, { area }) => {
    const user = await requireUser(ctx);
    await ctx.db.patch(user._id, { area: cleanText(area, "area", { max: 60, optional: true }) });
  },
});

/**
 * Your area, from the ZIP/postcode lookup or "Use my location" (which the server already turned into
 * the centre of a postal area). Rounded again here, so nothing finer than ~1 km is ever stored.
 */
export const setLocation = mutation({
  args: { country, lat: v.number(), lng: v.number(), label: v.string() },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const lat = roundCoord(args.lat);
    const lng = roundCoord(args.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || !inCountry(args.country, lat, lng)) {
      fail("That location doesn't look right. Please type your ZIP or postcode.");
    }
    const label = cleanRequired(args.label, "area name", 60);
    // Units follow the country (see me.units) unless the person picked miles or km themselves.
    await ctx.db.patch(user._id, { location: { country: args.country, lat, lng, label } });
  },
});

export const clearLocation = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    await ctx.db.patch(user._id, { location: undefined });
  },
});

export const setUnits = mutation({
  args: { units },
  handler: async (ctx, { units }) => {
    const user = await requireUser(ctx);
    await ctx.db.patch(user._id, { units });
  },
});
