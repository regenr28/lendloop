import { ConvexError } from "convex/values";
import type { QueryCtx, MutationCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";

type Ctx = QueryCtx | MutationCtx;

/** Error shown to people as-is. Never put internal details in it. */
export function fail(message: string): never {
  throw new ConvexError(message);
}

/** The signed-in user's row, or null when signed out or not set up yet. */
export async function currentUser(ctx: Ctx): Promise<Doc<"users"> | null> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;
  return await ctx.db
    .query("users")
    .withIndex("by_token", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
    .unique();
}

/** Every signed-in function starts here. Identity comes from the verified Clerk JWT only. */
export async function requireUser(ctx: Ctx): Promise<Doc<"users">> {
  const user = await currentUser(ctx);
  if (!user) fail("Please sign in first.");
  return user;
}

export async function requireAdmin(ctx: Ctx): Promise<Doc<"users">> {
  const user = await requireUser(ctx);
  if (user.role !== "admin") fail("Only admins can do that.");
  return user;
}

/** Owner-only access to a tool (admins use separate admin functions, on purpose). */
export async function requireOwnTool(ctx: Ctx, user: Doc<"users">, toolId: Id<"tools">): Promise<Doc<"tools">> {
  const tool = await ctx.db.get(toolId);
  if (!tool || tool.removedAt) fail("That tool isn't available any more.");
  if (tool.ownerId !== user._id) fail("You can only change your own listings.");
  return tool;
}

/** A loan the user takes part in, as lender or borrower. */
export async function requireLoanParty(
  ctx: Ctx,
  user: Doc<"users">,
  loanId: Id<"loans">,
): Promise<{ loan: Doc<"loans">; asLender: boolean }> {
  const loan = await ctx.db.get(loanId);
  if (!loan) fail("That loan doesn't exist.");
  if (loan.lenderId === user._id) return { loan, asLender: true };
  if (loan.borrowerId === user._id) return { loan, asLender: false };
  fail("You can only act on your own loans.");
}
