import type { QueryCtx } from "../_generated/server";
import type { Doc } from "../_generated/dataModel";
import { FAR_MAX_DAYS, FAR_MIN_ON_TIME, haversineKm } from "./geo";

/** Exact distance between two neighbors' area centres, or null if either hasn't set one. Server only. */
export function kmBetween(a: Doc<"users"> | null, b: Doc<"users"> | null): number | null {
  if (!a?.location || !b?.location) return null;
  return haversineKm(a.location, b.location);
}

/** Open problem reports other people filed about loans this person borrowed. */
export async function openReportsAbout(ctx: QueryCtx, borrower: Doc<"users">): Promise<number> {
  const loans = await ctx.db
    .query("loans")
    .withIndex("by_borrower", (q) => q.eq("borrowerId", borrower._id))
    .collect();
  let open = 0;
  for (const l of loans) {
    const reports = await ctx.db
      .query("reports")
      .withIndex("by_loan", (q) => q.eq("loanId", l._id))
      .collect();
    open += reports.filter((r) => r.status === "open" && r.reporterId !== borrower._id).length;
  }
  return open;
}

/**
 * Far requests (50 km / 30 mi or more): only for borrowers with a track record, and short loans.
 * Returns what the borrower still needs, in plain words, or an empty list if they qualify.
 */
export async function farRequirements(ctx: QueryCtx, borrower: Doc<"users">): Promise<string[]> {
  const missing: string[] = [];
  if (borrower.onTimeReturns < FAR_MIN_ON_TIME) {
    missing.push(
      `${FAR_MIN_ON_TIME} on-time returns (you have ${borrower.onTimeReturns})`,
    );
  }
  if ((await openReportsAbout(ctx, borrower)) > 0) missing.push("no open problem reports");
  return missing;
}

export { FAR_MAX_DAYS };
