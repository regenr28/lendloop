import { v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import { internal } from "./_generated/api";
import { fail, requireAdmin } from "./lib/auth";
import { cleanRequired } from "./lib/validate";
import { loanStatus } from "./schema";
import { todayUtc } from "./lib/dates";
import { queueLoanEvent } from "./lib/notify";

/** All loans. Admin only. */
export const allLoans = query({
  args: { status: v.optional(loanStatus), onlyReported: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const loans = await ctx.db.query("loans").order("desc").take(300);
    const today = todayUtc();
    const rows = [];
    for (const l of loans) {
      if (args.status && l.status !== args.status) continue;
      const reports = await ctx.db
        .query("reports")
        .withIndex("by_loan", (q) => q.eq("loanId", l._id))
        .collect();
      const open = reports.filter((r) => r.status === "open");
      if (args.onlyReported && open.length === 0) continue;
      const [tool, lender, borrower] = await Promise.all([
        ctx.db.get(l.toolId),
        ctx.db.get(l.lenderId),
        ctx.db.get(l.borrowerId),
      ]);
      rows.push({
        id: l._id,
        tool: tool?.name ?? "Removed tool",
        lender: lender?.firstName ?? "?",
        borrower: borrower?.firstName ?? "?",
        startDate: l.startDate,
        endDate: l.endDate,
        status: l.status,
        overdue: l.status === "approved" && l.endDate < today,
        reports: open.map((r) => ({ id: r._id, kind: r.kind, note: r.note, at: r._creationTime })),
      });
    }
    return rows;
  },
});

export const allListings = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const tools = await ctx.db.query("tools").order("desc").take(300);
    return Promise.all(
      tools.map(async (t) => {
        const owner = await ctx.db.get(t.ownerId);
        return {
          id: t._id,
          name: t.name,
          category: t.category,
          owner: owner?.firstName ?? "?",
          paused: t.paused,
          removed: !!t.removedAt,
          removedReason: t.removedReason ?? null,
        };
      }),
    );
  },
});

/** Remove any listing, with a reason. Open requests are cancelled and borrowers told. */
export const removeListing = mutation({
  args: { toolId: v.id("tools"), reason: v.string() },
  handler: async (ctx, { toolId, reason }) => {
    const admin = await requireAdmin(ctx);
    const tool = await ctx.db.get(toolId);
    if (!tool) fail("That listing doesn't exist.");
    if (tool.removedAt) return;
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_tool", (q) => q.eq("toolId", toolId))
      .collect();
    for (const l of loans.filter((l) => l.status === "requested")) {
      await ctx.db.patch(l._id, { status: "cancelled", decidedAt: Date.now() });
      const borrower = await ctx.db.get(l.borrowerId);
      if (borrower) await queueLoanEvent(ctx, { ...l, status: "cancelled" }, "request.cancelled", borrower);
    }
    await ctx.db.patch(toolId, {
      removedAt: Date.now(),
      removedBy: admin._id,
      removedReason: cleanRequired(reason, "reason", 200, 3),
    });
    console.log(JSON.stringify({ msg: "admin_remove_listing", admin: admin._id, toolId }));
  },
});

/** Undo a removal (requests cancelled by the removal stay cancelled). */
export const restoreListing = mutation({
  args: { toolId: v.id("tools") },
  handler: async (ctx, { toolId }) => {
    const admin = await requireAdmin(ctx);
    const tool = await ctx.db.get(toolId);
    if (!tool?.removedAt) return;
    await ctx.db.patch(toolId, { removedAt: undefined, removedBy: undefined, removedReason: undefined });
    console.log(JSON.stringify({ msg: "admin_restore_listing", admin: admin._id, toolId }));
  },
});

export const users = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const users = await ctx.db.query("users").order("desc").take(500);
    return users.map((u) => ({
      id: u._id,
      firstName: u.firstName,
      role: u.role,
      trustedLender: u.trustedLender,
      onTimeReturns: u.onTimeReturns,
      lateReturns: u.lateReturns,
      memberSince: u._creationTime,
    }));
  },
});

export const setTrustedLender = mutation({
  args: { userId: v.id("users"), trusted: v.boolean() },
  handler: async (ctx, { userId, trusted }) => {
    const admin = await requireAdmin(ctx);
    const user = await ctx.db.get(userId);
    if (!user) fail("That neighbor doesn't exist.");
    await ctx.db.patch(userId, { trustedLender: trusted });
    console.log(JSON.stringify({ msg: "admin_trusted_lender", admin: admin._id, userId, trusted }));
  },
});

export const resolveReport = mutation({
  args: { reportId: v.id("reports") },
  handler: async (ctx, { reportId }) => {
    const admin = await requireAdmin(ctx);
    const r = await ctx.db.get(reportId);
    if (!r || r.status === "resolved") return;
    await ctx.db.patch(reportId, { status: "resolved", resolvedAt: Date.now(), resolvedBy: admin._id });
    console.log(JSON.stringify({ msg: "admin_resolve_report", admin: admin._id, reportId }));
  },
});

/** Automation health: failed and pending deliveries, recent reminders, n8n errors. */
export const automation = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const failed = await ctx.db
      .query("deliveries")
      .withIndex("by_status", (q) => q.eq("status", "failed"))
      .order("desc")
      .take(50);
    const pending = await ctx.db
      .query("deliveries")
      .withIndex("by_status", (q) => q.eq("status", "pending"))
      .order("desc")
      .take(50);
    const reminders = await ctx.db.query("reminders").order("desc").take(20);
    const errors = await ctx.db.query("workflowErrors").order("desc").take(20);
    return {
      failed: failed.map((d) => ({
        id: d._id,
        event: d.event,
        attempts: d.attempts,
        lastError: d.lastError ?? null,
        at: d._creationTime,
      })),
      pending: pending.map((d) => ({
        id: d._id,
        event: d.event,
        attempts: d.attempts,
        lastError: d.lastError ?? null,
        at: d._creationTime,
      })),
      reminders: reminders.map((r) => ({
        id: r._id,
        loanId: r.loanId,
        date: r.reminderDate,
        status: r.status,
        at: r.updatedAt,
      })),
      errors: errors.map((e) => ({
        id: e._id,
        workflow: e.workflow,
        node: e.node ?? null,
        message: e.message,
        at: e.seenAt,
      })),
    };
  },
});

export const retryDelivery = mutation({
  args: { deliveryId: v.id("deliveries") },
  handler: async (ctx, { deliveryId }) => {
    const admin = await requireAdmin(ctx);
    const d = await ctx.db.get(deliveryId);
    if (!d || d.status !== "failed") fail("Only failed deliveries can be retried.");
    await ctx.db.patch(deliveryId, { status: "pending", attempts: 0, lastError: undefined });
    await ctx.scheduler.runAfter(0, internal.deliveries.send, { deliveryId });
    console.log(JSON.stringify({ msg: "admin_retry_delivery", admin: admin._id, deliveryId }));
  },
});

/**
 * Grant or revoke admin. Internal: callable only with the deployment's admin key, e.g.
 *   npx convex run admin:setRole '{"userId":"<id>","role":"admin"}'
 * There is deliberately no public path to change roles.
 */
export const setRole = internalMutation({
  args: { userId: v.id("users"), role: v.union(v.literal("user"), v.literal("admin")) },
  handler: async (ctx, { userId, role }) => {
    await ctx.db.patch(userId, { role });
    console.log(JSON.stringify({ msg: "admin_set_role", userId, role }));
  },
});

/**
 * Make the newest signed-in member an admin (for first-time setup):
 *   npx convex run admin:promoteNewestMember
 * Internal, so only someone holding the deployment admin key can run it. Seed users are skipped.
 */
export const promoteNewestMember = internalMutation({
  args: {},
  handler: async (ctx) => {
    const users = await ctx.db.query("users").order("desc").take(50);
    const newest = users.find((u) => !u.tokenIdentifier.startsWith("seed|"));
    if (!newest) return { ok: false, message: "Nobody has signed in yet. Sign in to the app first, then run this again." };
    await ctx.db.patch(newest._id, { role: "admin" });
    return { ok: true, message: `${newest.firstName} is now an admin.` };
  },
});
