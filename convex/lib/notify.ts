import type { MutationCtx } from "../_generated/server";
import type { Doc } from "../_generated/dataModel";
import { internal } from "../_generated/api";

export type LoanEvent =
  | "request.created"
  | "request.approved"
  | "request.declined"
  | "request.cancelled"
  | "request.expired"
  | "loan.returned";

/**
 * Queue a signed webhook to n8n about a loan.
 *
 * Data minimisation: the payload carries only what a notification needs:
 * opaque ids, the recipient's first name, the tool name, dates and the new status.
 * No emails, addresses, pickup notes, messages or descriptions ever leave Convex.
 */
export async function queueLoanEvent(ctx: MutationCtx, loan: Doc<"loans">, event: LoanEvent, recipient: Doc<"users">) {
  const tool = await ctx.db.get(loan.toolId);
  const idempotencyKey = `${loan._id}:${event}`;
  const existing = await ctx.db
    .query("deliveries")
    .withIndex("by_key", (q) => q.eq("idempotencyKey", idempotencyKey))
    .unique();
  if (existing) return existing._id;

  const body = JSON.stringify({
    event,
    idempotencyKey,
    occurredAt: new Date().toISOString(),
    loan: {
      id: loan._id,
      status: loan.status,
      startDate: loan.startDate,
      endDate: loan.endDate,
    },
    recipient: { id: recipient._id, firstName: recipient.firstName },
    tool: { name: tool?.name ?? "a tool" },
  });

  const deliveryId = await ctx.db.insert("deliveries", {
    loanId: loan._id,
    event,
    idempotencyKey,
    body,
    status: "pending",
    attempts: 0,
  });
  await ctx.scheduler.runAfter(0, internal.deliveries.send, { deliveryId });
  return deliveryId;
}
