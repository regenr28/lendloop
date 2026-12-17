import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { category, condition } from "./schema";
import { fail, requireOwnTool, requireUser } from "./lib/auth";
import { cleanRequired, cleanText, intInRange } from "./lib/validate";
import { availabilityOf, upcomingBookings } from "./lib/availability";
import { queueLoanEvent } from "./lib/notify";
import { FAR_MAX_DAYS, approxKm, isFar } from "./lib/geo";
import { farRequirements, kmBetween } from "./lib/far";
import type { Doc } from "./_generated/dataModel";

const listedAt = (t: Doc<"tools">) => t.listedAt ?? t._creationTime;

const PUBLIC_LIMIT = 60;

/**
 * Public page. Name, category and when it was listed only: no owner, no condition, no location,
 * no ids beyond a React key. Only tools that can be borrowed right now are shown, newest first.
 */
export const publicList = query({
  args: {},
  handler: async (ctx) => {
    const tools = (await ctx.db.query("tools").order("desc").take(200)).sort((a, b) => listedAt(b) - listedAt(a));
    const out: { key: string; name: string; category: string; listedAt: number }[] = [];
    for (const t of tools) {
      if (t.removedAt || t.paused) continue;
      const a = await availabilityOf(ctx, t);
      if (a.status !== "available") continue;
      out.push({ key: t._id, name: t.name, category: t.category, listedAt: listedAt(t) });
      if (out.length >= PUBLIC_LIMIT) break;
    }
    return { tools: out, total: out.length };
  },
});

/** All tools, with availability, for signed-in neighbors. */
export const list = query({
  args: { category: v.optional(category) },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const tools = args.category
      ? await ctx.db
          .query("tools")
          .withIndex("by_category", (q) => q.eq("category", args.category!))
          .collect()
      : await ctx.db.query("tools").collect();
    const rows = [];
    for (const t of tools) {
      if (t.removedAt) continue;
      const owner = await ctx.db.get(t.ownerId);
      const a = await availabilityOf(ctx, t);
      const km = t.ownerId === user._id ? null : kmBetween(user, owner);
      const approx = km == null ? null : approxKm(km);
      rows.push({
        id: t._id,
        name: t.name,
        category: t.category,
        condition: t.condition,
        maxDays: t.maxDays,
        availability: a.status,
        freeFrom: a.freeFrom,
        isMine: t.ownerId === user._id,
        listedAt: listedAt(t),
        // Rounded distance only (null if either of you hasn't set an area).
        approxKm: approx,
        far: isFar(approx),
        owner: {
          firstName: owner?.firstName ?? "Neighbor",
          trustedLender: owner?.trustedLender ?? false,
          area: owner?.area ?? null,
        },
      });
    }
    const order = { available: 0, on_loan: 1, paused: 2 } as const;
    return rows.sort((a, b) => order[a.availability] - order[b.availability] || a.name.localeCompare(b.name));
  },
});

/** One tool. Pickup notes are private until the lender approves this borrower. */
export const get = query({
  args: { toolId: v.id("tools") },
  handler: async (ctx, { toolId }) => {
    const user = await requireUser(ctx);
    const t = await ctx.db.get(toolId);
    if (!t || t.removedAt) return null;
    const owner = await ctx.db.get(t.ownerId);
    const bookings = await upcomingBookings(ctx, t._id);
    const isMine = t.ownerId === user._id;
    const approvedForMe = bookings.some((b) => b.borrowerId === user._id);
    const a = await availabilityOf(ctx, t);
    const km = isMine ? null : kmBetween(user, owner);
    const approx = km == null ? null : approxKm(km);
    const far = isFar(approx);
    return {
      id: t._id,
      name: t.name,
      category: t.category,
      condition: t.condition,
      description: t.description,
      maxDays: t.maxDays,
      includedItems: t.includedItems ?? null,
      paused: t.paused,
      availability: a.status,
      isMine,
      listedAt: listedAt(t),
      approxKm: approx,
      far,
      // What the far rule still needs from you (empty when you qualify), and the shorter loan limit.
      farMissing: far ? await farRequirements(ctx, user) : [],
      farMaxDays: FAR_MAX_DAYS,
      // The lender has set an area but you haven't: requests need yours first.
      needsLocation: !isMine && !!owner?.location && !user.location,
      pickupNotes: isMine || approvedForMe ? (t.pickupNotes ?? null) : null,
      booked: bookings.map((b) => ({ startDate: b.startDate, endDate: b.endDate })),
      owner: {
        firstName: owner?.firstName ?? "Neighbor",
        trustedLender: owner?.trustedLender ?? false,
        area: owner?.area ?? null,
        memberSince: owner?._creationTime ?? null,
      },
    };
  },
});

export const mine = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
      .collect();
    const rows = [];
    for (const t of tools) {
      if (t.removedAt) continue;
      const loans = await ctx.db
        .query("loans")
        .withIndex("by_tool", (q) => q.eq("toolId", t._id))
        .collect();
      const a = await availabilityOf(ctx, t);
      rows.push({
        id: t._id,
        name: t.name,
        category: t.category,
        condition: t.condition,
        description: t.description,
        maxDays: t.maxDays,
        includedItems: t.includedItems ?? null,
        pickupNotes: t.pickupNotes ?? null,
        paused: t.paused,
        availability: a.status,
        pendingRequests: loans.filter((l) => l.status === "requested").length,
      });
    }
    return rows;
  },
});

const toolFields = {
  name: v.string(),
  category,
  condition,
  description: v.string(),
  maxDays: v.number(),
  includedItems: v.optional(v.string()),
  pickupNotes: v.optional(v.string()),
};

function cleanToolFields(a: {
  name: string;
  description: string;
  maxDays: number;
  includedItems?: string;
  pickupNotes?: string;
}) {
  return {
    name: cleanRequired(a.name, "tool name", 60, 2),
    description: cleanRequired(a.description, "short description", 400),
    maxDays: intInRange(a.maxDays, "Longest loan", 1, 30),
    includedItems: cleanText(a.includedItems, "list of what's included", { max: 200, optional: true }),
    pickupNotes: cleanText(a.pickupNotes, "pickup notes", { max: 300, optional: true }),
  };
}

export const create = mutation({
  args: toolFields,
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const mineCount = (
      await ctx.db
        .query("tools")
        .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
        .collect()
    ).filter((t) => !t.removedAt).length;
    if (mineCount >= 50) fail("You can list up to 50 tools.");
    return await ctx.db.insert("tools", {
      ownerId: user._id, // Always the caller. Never taken from arguments.
      category: args.category,
      condition: args.condition,
      ...cleanToolFields(args),
      paused: false,
      listedAt: Date.now(),
    });
  },
});

export const update = mutation({
  args: { toolId: v.id("tools"), ...toolFields },
  handler: async (ctx, { toolId, ...args }) => {
    const user = await requireUser(ctx);
    await requireOwnTool(ctx, user, toolId);
    await ctx.db.patch(toolId, { category: args.category, condition: args.condition, ...cleanToolFields(args) });
  },
});

export const setPaused = mutation({
  args: { toolId: v.id("tools"), paused: v.boolean() },
  handler: async (ctx, { toolId, paused }) => {
    const user = await requireUser(ctx);
    await requireOwnTool(ctx, user, toolId);
    await ctx.db.patch(toolId, { paused });
  },
});

/** Owner deletes a listing. Open requests are cancelled; tools out on loan can't be deleted. */
export const remove = mutation({
  args: { toolId: v.id("tools") },
  handler: async (ctx, { toolId }) => {
    const user = await requireUser(ctx);
    await requireOwnTool(ctx, user, toolId);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_tool", (q) => q.eq("toolId", toolId))
      .collect();
    if (loans.some((l) => l.status === "approved")) {
      fail("This tool has an approved loan. Mark it returned or cancel the loan first.");
    }
    for (const l of loans.filter((l) => l.status === "requested")) {
      await ctx.db.patch(l._id, { status: "cancelled", decidedAt: Date.now() });
      const borrower = await ctx.db.get(l.borrowerId);
      if (borrower) await queueLoanEvent(ctx, { ...l, status: "cancelled" }, "request.cancelled", borrower);
    }
    await ctx.db.patch(toolId, { removedAt: Date.now(), removedBy: user._id, removedReason: "Removed by owner" });
  },
});
