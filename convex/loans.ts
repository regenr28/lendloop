import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { fail, requireLoanParty, requireUser } from "./lib/auth";
import { addDays, daysBetween, isIsoDate, overlaps, todayUtc } from "./lib/dates";
import { cleanText } from "./lib/validate";
import { queueLoanEvent } from "./lib/notify";
import { loanActivity } from "./lib/activity";
import { FAR_MAX_DAYS, approxKm, isFar } from "./lib/geo";
import { farRequirements, kmBetween } from "./lib/far";

const MAX_DAYS_AHEAD = 90;

/** New members (no on-time return yet) may have one open request or loan at a time. */
export async function trustLadderAllows(ctx: QueryCtx, borrower: Doc<"users">): Promise<boolean> {
  if (borrower.onTimeReturns > 0) return true;
  const mine = await ctx.db
    .query("loans")
    .withIndex("by_borrower", (q) => q.eq("borrowerId", borrower._id))
    .collect();
  return !mine.some((l) => l.status === "requested" || l.status === "approved");
}

async function approvedOverlap(ctx: QueryCtx, toolId: Id<"tools">, start: string, end: string, exceptId?: Id<"loans">) {
  const loans = await ctx.db
    .query("loans")
    .withIndex("by_tool", (q) => q.eq("toolId", toolId))
    .collect();
  return loans.some(
    (l) => l._id !== exceptId && l.status === "approved" && overlaps(l.startDate, l.endDate, start, end),
  );
}

async function notify(
  ctx: MutationCtx,
  loan: Doc<"loans">,
  event: Parameters<typeof queueLoanEvent>[2],
  to: Id<"users">,
) {
  const recipient = await ctx.db.get(to);
  if (recipient) await queueLoanEvent(ctx, loan, event, recipient);
}

export const request = mutation({
  args: {
    toolId: v.id("tools"),
    startDate: v.string(),
    endDate: v.string(),
    message: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool || tool.removedAt) fail("That tool isn't available any more.");
    if (tool.ownerId === user._id) fail("You can't borrow your own tool.");
    if (tool.paused) fail("The lender has paused this tool for now.");

    const { startDate, endDate } = args;
    if (!isIsoDate(startDate) || !isIsoDate(endDate)) fail("Please pick valid dates.");
    const today = todayUtc();
    // One day of slack: a neighbor a few time zones behind UTC may still be on "yesterday".
    if (startDate < addDays(today, -1)) fail("The start date can't be in the past.");
    if (endDate < startDate) fail("The end date must be on or after the start date.");
    if (startDate > addDays(today, MAX_DAYS_AHEAD)) fail(`You can ask up to ${MAX_DAYS_AHEAD} days ahead.`);
    const days = daysBetween(startDate, endDate);
    if (days > tool.maxDays)
      fail(`This lender lends it for up to ${tool.maxDays} day${tool.maxDays === 1 ? "" : "s"}.`);

    if (await approvedOverlap(ctx, tool._id, startDate, endDate)) fail("It's already booked on some of those days.");
    const mine = await ctx.db
      .query("loans")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", user._id))
      .collect();
    if (mine.some((l) => l.toolId === tool._id && l.status === "requested")) {
      fail("You already have a request waiting for this tool.");
    }
    if (!(await trustLadderAllows(ctx, user))) {
      fail("New members can borrow one tool at a time until their first on-time return.");
    }

    // Distance. If the lender has set an area, the borrower must too, so the far rule can't be skipped.
    const lender = await ctx.db.get(tool.ownerId);
    if (lender?.location && !user.location) {
      fail("Add your ZIP or postcode first (at the top of All tools), so the lender can see how far away you are.");
    }
    const km = kmBetween(user, lender);
    const approx = km == null ? undefined : approxKm(km);
    if (isFar(approx)) {
      const missing = await farRequirements(ctx, user);
      if (missing.length > 0) {
        fail(`This tool is far from you. Far requests need ${missing.join(" and ")}.`);
      }
      if (days > FAR_MAX_DAYS) fail(`For tools this far away, loans are up to ${FAR_MAX_DAYS} days.`);
    }

    const loanId = await ctx.db.insert("loans", {
      toolId: tool._id,
      lenderId: tool.ownerId,
      borrowerId: user._id,
      startDate,
      endDate,
      status: "requested",
      message: cleanText(args.message, "message", { max: 300, optional: true }),
      approxKm: approx,
    });
    const loan = (await ctx.db.get(loanId))!;
    await notify(ctx, loan, "request.created", loan.lenderId);
    return loanId;
  },
});

export const approve = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const user = await requireUser(ctx);
    const { loan, asLender } = await requireLoanParty(ctx, user, loanId);
    if (!asLender) fail("Only the lender can approve.");
    if (loan.status !== "requested") fail("This request has already been answered.");
    if (loan.endDate < todayUtc()) fail("These dates have passed. Decline it instead.");
    if (await approvedOverlap(ctx, loan.toolId, loan.startDate, loan.endDate, loan._id)) {
      fail("You've already approved someone for some of these days.");
    }
    await ctx.db.patch(loan._id, { status: "approved", decidedAt: Date.now() });
    await notify(ctx, { ...loan, status: "approved" }, "request.approved", loan.borrowerId);

    // Auto-decline other waiting requests for the same days, so nobody is left hanging.
    const others = await ctx.db
      .query("loans")
      .withIndex("by_tool", (q) => q.eq("toolId", loan.toolId))
      .collect();
    for (const o of others) {
      if (
        o._id !== loan._id &&
        o.status === "requested" &&
        overlaps(o.startDate, o.endDate, loan.startDate, loan.endDate)
      ) {
        await ctx.db.patch(o._id, { status: "declined", decidedAt: Date.now() });
        await notify(ctx, { ...o, status: "declined" }, "request.declined", o.borrowerId);
      }
    }
  },
});

export const decline = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const user = await requireUser(ctx);
    const { loan, asLender } = await requireLoanParty(ctx, user, loanId);
    if (!asLender) fail("Only the lender can decline.");
    if (loan.status !== "requested") fail("This request has already been answered.");
    await ctx.db.patch(loan._id, { status: "declined", decidedAt: Date.now() });
    await notify(ctx, { ...loan, status: "declined" }, "request.declined", loan.borrowerId);
  },
});

/** Borrower withdraws a request, or cancels an approved loan before it starts. */
export const cancel = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const user = await requireUser(ctx);
    const { loan, asLender } = await requireLoanParty(ctx, user, loanId);
    if (asLender) fail("Lenders decline requests instead of cancelling them.");
    const canCancel = loan.status === "requested" || (loan.status === "approved" && !loan.handedOverAt);
    if (!canCancel) fail("This loan can't be cancelled now.");
    await ctx.db.patch(loan._id, { status: "cancelled", decidedAt: Date.now() });
    await notify(ctx, { ...loan, status: "cancelled" }, "request.cancelled", loan.lenderId);
  },
});

export const markHandedOver = mutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const user = await requireUser(ctx);
    const { loan, asLender } = await requireLoanParty(ctx, user, loanId);
    if (!asLender) fail("Only the lender can confirm the handover.");
    if (loan.status !== "approved" || loan.handedOverAt) fail("This loan can't be handed over now.");
    await ctx.db.patch(loan._id, { handedOverAt: Date.now() });
  },
});

/** Lender confirms the tool is back. A problem creates a report the admins can see. */
export const markReturned = mutation({
  args: {
    loanId: v.id("loans"),
    allGood: v.boolean(),
    note: v.optional(v.string()),
  },
  handler: async (ctx, { loanId, allGood, note }) => {
    const user = await requireUser(ctx);
    const { loan, asLender } = await requireLoanParty(ctx, user, loanId);
    if (!asLender) fail("Only the lender can mark a tool as returned.");
    if (loan.status !== "approved") fail("Only approved loans can be marked returned.");
    const cleanNote = cleanText(note, "note", { max: 500, optional: true });
    if (!allGood && !cleanNote) fail("Please say briefly what's wrong.");

    const onTime = todayUtc() <= loan.endDate;
    await ctx.db.patch(loan._id, { status: "returned", returnedAt: Date.now(), returnedOnTime: onTime });
    const borrower = await ctx.db.get(loan.borrowerId);
    if (borrower) {
      await ctx.db.patch(
        borrower._id,
        onTime ? { onTimeReturns: borrower.onTimeReturns + 1 } : { lateReturns: borrower.lateReturns + 1 },
      );
    }
    if (!allGood) {
      await ctx.db.insert("reports", {
        loanId: loan._id,
        reporterId: user._id,
        kind: "damage",
        note: cleanNote!,
        status: "open",
      });
    }
    await notify(ctx, { ...loan, status: "returned" }, "loan.returned", loan.borrowerId);
  },
});

async function loanRow(ctx: QueryCtx, l: Doc<"loans">, viewer: Doc<"users">) {
  const tool = await ctx.db.get(l.toolId);
  const other = await ctx.db.get(viewer._id === l.lenderId ? l.borrowerId : l.lenderId);
  const today = todayUtc();
  const reports = await ctx.db
    .query("reports")
    .withIndex("by_loan", (q) => q.eq("loanId", l._id))
    .collect();
  return {
    id: l._id,
    status: l.status,
    startDate: l.startDate,
    endDate: l.endDate,
    message: l.message ?? null,
    handedOver: !!l.handedOverAt,
    overdue: l.status === "approved" && l.endDate < today,
    returnedOnTime: l.returnedOnTime ?? null,
    openReports: reports.filter((r) => r.status === "open").length,
    // Rounded distance when the request was sent, for the "far away" warning. Never coordinates.
    approxKm: l.approxKm ?? null,
    far: isFar(l.approxKm),
    tool: {
      id: l.toolId,
      name: tool?.name ?? "Removed tool",
      category: tool?.category ?? "other",
      includedItems: tool?.includedItems ?? null,
      // Private details only once approved, and only for the two people involved.
      pickupNotes: l.status === "approved" ? (tool?.pickupNotes ?? null) : null,
    },
    other: {
      firstName: other?.firstName ?? "Neighbor",
      memberSince: other?._creationTime ?? null,
      onTimeReturns: other?.onTimeReturns ?? 0,
      lateReturns: other?.lateReturns ?? 0,
      trustedLender: other?.trustedLender ?? false,
      area: other?.area ?? null,
    },
    activity: await loanActivity(ctx, l._id),
  };
}

export const myRequests = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", user._id))
      .order("desc")
      .take(100);
    return Promise.all(loans.map((l) => loanRow(ctx, l, user)));
  },
});

export const incoming = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_lender", (q) => q.eq("lenderId", user._id))
      .order("desc")
      .take(100);
    return Promise.all(loans.map((l) => loanRow(ctx, l, user)));
  },
});

/** Whether the signed-in user may send a new request right now (trust ladder hint for the UI). */
export const canRequest = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    return { allowed: await trustLadderAllows(ctx, user), isNewMember: user.onTimeReturns === 0 };
  },
});
