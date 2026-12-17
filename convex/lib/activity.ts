import type { QueryCtx } from "../_generated/server";
import type { Id } from "../_generated/dataModel";

export type ActivityItem = { label: string; status: "ok" | "pending" | "failed"; at: number };

const EVENT_LABEL: Record<string, string> = {
  "request.created": "Lender notified of the request",
  "request.approved": "Borrower notified: approved",
  "request.declined": "Borrower notified: declined",
  "request.cancelled": "Notified: cancelled",
  "request.expired": "Borrower notified: request expired",
  "loan.returned": "Borrower notified: returned",
};

/** Recent automation on a loan ("Reminder sent 2 days ago"), newest first. */
export async function loanActivity(ctx: QueryCtx, loanId: Id<"loans">): Promise<ActivityItem[]> {
  const deliveries = await ctx.db
    .query("deliveries")
    .withIndex("by_loan", (q) => q.eq("loanId", loanId))
    .collect();
  const reminders = await ctx.db
    .query("reminders")
    .withIndex("by_loan", (q) => q.eq("loanId", loanId))
    .collect();
  const items: ActivityItem[] = [
    ...deliveries.map((d) => ({
      label: EVENT_LABEL[d.event] ?? d.event,
      status:
        d.status === "delivered" ? ("ok" as const) : d.status === "failed" ? ("failed" as const) : ("pending" as const),
      at: d.deliveredAt ?? d._creationTime,
    })),
    ...reminders.map((r) => ({
      label: r.status === "sent" ? "Overdue reminder sent" : "Overdue reminder failed",
      status: r.status === "sent" ? ("ok" as const) : ("failed" as const),
      at: r.updatedAt,
    })),
  ];
  return items.sort((a, b) => b.at - a.at).slice(0, 5);
}
