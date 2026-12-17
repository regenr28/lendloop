import { internalMutation } from "./_generated/server";
import type { Id } from "./_generated/dataModel";

const DAY = 24 * 60 * 60 * 1000;

/**
 * Demo neighbors around New York City, so reviewers can try distances with any NYC ZIP (e.g. 10001).
 * Locations are ZIP-area centres from the same GeoNames table the app uses, rounded to 0.01.
 * From 10001: Sam ~1 mi, Lina and Maya ~3-4 mi, Dev ~15 mi, Priya ~30 mi and Tom ~45 mi (far),
 * Rosa in Philadelphia ~85 mi (only with "Any distance").
 */
const NEIGHBORS = [
  { key: "maya", firstName: "Maya", area: "Near Cadman Plaza", onTime: 6, trusted: true, loc: ["US", 40.69, -73.99, "Brooklyn, NY 11201"] },
  { key: "sam", firstName: "Sam", area: "Near Tompkins Square", onTime: 2, trusted: false, loc: ["US", 40.73, -73.99, "New York, NY 10003"] },
  { key: "lina", firstName: "Lina", area: "Near Grove Street", onTime: 0, trusted: false, loc: ["US", 40.72, -74.05, "Jersey City, NJ 07302"] },
  { key: "dev", firstName: "Dev", area: "Near Getty Square", onTime: 4, trusted: false, loc: ["US", 40.95, -73.87, "Yonkers, NY 10701"] },
  { key: "priya", firstName: "Priya", area: "Near Cove Island", onTime: 3, trusted: false, loc: ["US", 41.05, -73.54, "Stamford, CT 06901"] },
  { key: "tom", firstName: "Tom", area: "Near Palmer Square", onTime: 5, trusted: true, loc: ["US", 40.37, -74.64, "Princeton, NJ 08540"] },
  { key: "rosa", firstName: "Rosa", area: "Near Rittenhouse Square", onTime: 1, trusted: false, loc: ["US", 39.95, -75.17, "Philadelphia, PA 19103"] },
] as const;

type Key = (typeof NEIGHBORS)[number]["key"];

const TOOLS: {
  owner: Key;
  daysAgo: number;
  name: string;
  category: "power_tools" | "garden" | "kitchen" | "camping" | "home_diy" | "cleaning" | "other";
  condition: "like_new" | "good" | "fair" | "worn";
  description: string;
  maxDays: number;
  includedItems?: string;
}[] = [
  { owner: "maya", daysAgo: 2, name: "Cordless drill", category: "power_tools", condition: "good", description: "18V drill with a set of wood and masonry bits.", maxDays: 3, includedItems: "2 batteries, charger, bit set" },
  { owner: "maya", daysAgo: 9, name: "Hedge trimmer", category: "garden", condition: "like_new", description: "Battery hedge trimmer, light and quiet.", maxDays: 2, includedItems: "Battery, blade cover" },
  { owner: "sam", daysAgo: 1, name: "Stand mixer", category: "kitchen", condition: "good", description: "Stand mixer with a 4.5 L bowl.", maxDays: 4, includedItems: "Whisk, dough hook, flat beater" },
  { owner: "sam", daysAgo: 20, name: "4-person tent", category: "camping", condition: "good", description: "Dome tent, quick to pitch, sleeps four.", maxDays: 7, includedItems: "Poles, pegs, rain fly" },
  { owner: "lina", daysAgo: 5, name: "Circular saw", category: "power_tools", condition: "fair", description: "Corded circular saw for straight cuts in wood. Blade guard works.", maxDays: 2, includedItems: "Blade, guard, manual" },
  { owner: "maya", daysAgo: 0.2, name: "Pressure washer", category: "garden", condition: "good", description: "For patios, bikes and fences.", maxDays: 2, includedItems: "Hose, 2 nozzles" },
  { owner: "lina", daysAgo: 40, name: "Camp stove", category: "camping", condition: "like_new", description: "Two-burner gas stove. Gas not included.", maxDays: 7 },
  { owner: "sam", daysAgo: 3, name: "6 ft step ladder", category: "home_diy", condition: "good", description: "Aluminium step ladder with a tool tray.", maxDays: 3 },
  { owner: "dev", daysAgo: 12, name: "Wet tile cutter", category: "home_diy", condition: "good", description: "Cuts ceramic and porcelain tiles up to 60 cm. Use it outside or in a garage.", maxDays: 4, includedItems: "Water tray, spare blade" },
  { owner: "dev", daysAgo: 6, name: "Leaf blower", category: "garden", condition: "fair", description: "Corded leaf blower. Loud, so best used after 9 am.", maxDays: 2 },
  { owner: "priya", daysAgo: 4, name: "Carpet cleaner", category: "cleaning", condition: "good", description: "Upright carpet cleaner for rugs and stairs.", maxDays: 2, includedItems: "Stair tool, half a bottle of cleaner" },
  { owner: "tom", daysAgo: 15, name: "Camping hammock", category: "camping", condition: "like_new", description: "Two-person hammock with tree straps.", maxDays: 5, includedItems: "Straps, carabiners, bag" },
  { owner: "rosa", daysAgo: 30, name: "Lawn aerator", category: "garden", condition: "worn", description: "Manual core aerator. Heavy but works well.", maxDays: 3 },
];

/**
 * Demo data: npx convex run seed:run
 * Creates sample neighbors (who can't sign in) and their tools. Safe to run again: it adds anything
 * missing (for example locations on an older install) and never duplicates a tool.
 */
export const run = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const ids = {} as Record<Key, Id<"users">>;
    let added = 0;
    for (const n of NEIGHBORS) {
      const [country, lat, lng, label] = n.loc;
      const location = { country, lat, lng, label };
      const existing = await ctx.db
        .query("users")
        .withIndex("by_token", (q) => q.eq("tokenIdentifier", `seed|${n.key}`))
        .unique();
      if (existing) {
        ids[n.key] = existing._id;
        if (!existing.location) await ctx.db.patch(existing._id, { location, area: n.area });
        continue;
      }
      ids[n.key] = await ctx.db.insert("users", {
        tokenIdentifier: `seed|${n.key}`,
        firstName: n.firstName,
        area: n.area,
        location,
        role: "user",
        trustedLender: n.trusted,
        onTimeReturns: n.onTime,
        lateReturns: 0,
      });
    }
    for (const { owner, daysAgo, ...t } of TOOLS) {
      const theirs = await ctx.db
        .query("tools")
        .withIndex("by_owner", (q) => q.eq("ownerId", ids[owner]))
        .collect();
      if (theirs.some((x) => x.name === t.name)) continue;
      await ctx.db.insert("tools", {
        ...t,
        ownerId: ids[owner],
        paused: false,
        listedAt: Math.round(now - daysAgo * DAY),
        pickupNotes: "Sample listing: pickup details appear here after approval.",
      });
      added++;
    }
    return { seeded: added > 0, toolsAdded: added };
  },
});
