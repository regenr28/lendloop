import { internalMutation } from "./_generated/server";
import { todayUtc } from "./lib/dates";
import { queueLoanEvent } from "./lib/notify";

export const REQUEST_TTL_MS = 48 * 60 * 60 * 1000;

export const expireStaleRequests = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const today = todayUtc(now);
    const waiting = await ctx.db
      .query("loans")
      .withIndex("by_status_end", (q) => q.eq("status", "requested"))
      .take(500);
    let expired = 0;
    for (const l of waiting) {
      if (now - l._creationTime < REQUEST_TTL_MS && l.startDate >= today) continue;
      await ctx.db.patch(l._id, { status: "expired", decidedAt: now });
      const borrower = await ctx.db.get(l.borrowerId);
      if (borrower) await queueLoanEvent(ctx, { ...l, status: "expired" }, "request.expired", borrower);
      expired++;
    }
    if (expired) console.log(JSON.stringify({ msg: "requests_expired", count: expired }));
  },
});
