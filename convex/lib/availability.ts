import type { QueryCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import { todayUtc } from "./dates";

export type Availability = "available" | "on_loan" | "paused";

/** Approved loans for a tool (not yet returned), soonest first. */
export async function upcomingBookings(ctx: QueryCtx, toolId: Id<"tools">) {
  const loans = await ctx.db
    .query("loans")
    .withIndex("by_tool", (q) => q.eq("toolId", toolId))
    .collect();
  return loans.filter((l) => l.status === "approved").sort((a, b) => a.startDate.localeCompare(b.startDate));
}

export async function availabilityOf(
  ctx: QueryCtx,
  tool: Doc<"tools">,
): Promise<{ status: Availability; freeFrom: string | null }> {
  if (tool.paused) return { status: "paused", freeFrom: null };
  const today = todayUtc();
  const bookings = await upcomingBookings(ctx, tool._id);
  const current = bookings.find((l) => l.startDate <= today);
  if (current) return { status: "on_loan", freeFrom: current.endDate };
  return { status: "available", freeFrom: null };
}
