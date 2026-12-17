import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";
import { daysBetween, isIsoDate, todayUtc } from "./lib/dates";

/**
 * Overdue loans for the daily reminder run. Minimal fields only:
 * opaque ids, first name, tool name and dates. Loans already reminded today are skipped,
 * so a re-run of the workflow on the same day sends nothing twice.
 */
export const overdueLoans = internalQuery({
  args: { today: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const today = args.today ?? todayUtc();
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_status_end", (q) => q.eq("status", "approved").lt("endDate", today))
      .take(500);
    const out = [];
    for (const l of loans) {
      const key = `${l._id}:${today}`;
      const done = await ctx.db
        .query("reminders")
        .withIndex("by_key", (q) => q.eq("idempotencyKey", key))
        .unique();
      if (done?.status === "sent") continue;
      const [borrower, tool] = await Promise.all([ctx.db.get(l.borrowerId), ctx.db.get(l.toolId)]);
      out.push({
        loanId: l._id,
        reminderDate: today,
        idempotencyKey: key,
        borrower: { id: l.borrowerId, firstName: borrower?.firstName ?? "Neighbor" },
        tool: { name: tool?.name ?? "a tool" },
        dueDate: l.endDate,
        daysOverdue: daysBetween(l.endDate, today) - 1,
      });
    }
    return { runDate: today, loans: out };
  },
});

/**
 * Idempotent write-back of a reminder result. Keyed by loan + day:
 * retries and duplicate deliveries update one row, and "sent" is never downgraded.
 */
export const recordReminder = internalMutation({
  args: {
    loanId: v.string(),
    reminderDate: v.string(),
    status: v.union(v.literal("sent"), v.literal("failed")),
    runId: v.string(),
  },
  handler: async (ctx, args) => {
    const loanId = ctx.db.normalizeId("loans", args.loanId);
    if (!loanId) return { ok: false as const, error: "unknown_loan" };
    if (!isIsoDate(args.reminderDate)) return { ok: false as const, error: "bad_date" };
    const loan = await ctx.db.get(loanId);
    if (!loan) return { ok: false as const, error: "unknown_loan" };

    const idempotencyKey = `${loanId}:${args.reminderDate}`;
    const existing = await ctx.db
      .query("reminders")
      .withIndex("by_key", (q) => q.eq("idempotencyKey", idempotencyKey))
      .unique();
    if (existing) {
      if (existing.status === "sent" || existing.status === args.status) {
        return { ok: true as const, duplicate: true };
      }
      await ctx.db.patch(existing._id, { status: args.status, runId: args.runId.slice(0, 100), updatedAt: Date.now() });
      return { ok: true as const, duplicate: false };
    }
    await ctx.db.insert("reminders", {
      loanId,
      reminderDate: args.reminderDate,
      idempotencyKey,
      status: args.status,
      runId: args.runId.slice(0, 100),
      updatedAt: Date.now(),
    });
    return { ok: true as const, duplicate: false };
  },
});

/** Called by the n8n error workflow. One row per failed execution (idempotent). */
export const recordWorkflowError = internalMutation({
  args: { workflow: v.string(), executionId: v.string(), node: v.optional(v.string()), message: v.string() },
  handler: async (ctx, a) => {
    const executionId = a.executionId.slice(0, 100);
    const existing = await ctx.db
      .query("workflowErrors")
      .withIndex("by_execution", (q) => q.eq("executionId", executionId))
      .unique();
    if (existing) return { ok: true, duplicate: true };
    await ctx.db.insert("workflowErrors", {
      workflow: a.workflow.slice(0, 100),
      executionId,
      node: a.node?.slice(0, 100),
      message: a.message.slice(0, 500),
      seenAt: Date.now(),
    });
    return { ok: true, duplicate: false };
  },
});
