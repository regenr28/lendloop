import { v } from "convex/values";
import { mutation } from "./_generated/server";
import { fail, requireLoanParty, requireUser } from "./lib/auth";
import { cleanRequired } from "./lib/validate";

/** Either side of a loan can report a problem. Admins see open reports. */
export const create = mutation({
  args: {
    loanId: v.id("loans"),
    kind: v.union(v.literal("damage"), v.literal("missing_parts"), v.literal("not_returned"), v.literal("other")),
    note: v.string(),
  },
  handler: async (ctx, { loanId, kind, note }) => {
    const user = await requireUser(ctx);
    const { loan } = await requireLoanParty(ctx, user, loanId);
    if (loan.status !== "approved" && loan.status !== "returned")
      fail("You can report problems on approved or returned loans.");
    const open = await ctx.db
      .query("reports")
      .withIndex("by_loan", (q) => q.eq("loanId", loanId))
      .collect();
    if (open.filter((r) => r.reporterId === user._id && r.status === "open").length >= 3) {
      fail("You already have open reports on this loan. An admin will look at them.");
    }
    return await ctx.db.insert("reports", {
      loanId,
      reporterId: user._id,
      kind,
      note: cleanRequired(note, "description of the problem", 500, 5),
      status: "open",
    });
  },
});
