import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { COUNTRIES } from "./lib/geo";

export const CATEGORIES = ["power_tools", "garden", "kitchen", "camping", "home_diy", "cleaning", "other"] as const;

export const CONDITIONS = ["like_new", "good", "fair", "worn"] as const;

export const country = v.union(...COUNTRIES.map((c) => v.literal(c)));
export const units = v.union(v.literal("mi"), v.literal("km"));

export const category = v.union(...CATEGORIES.map((c) => v.literal(c)));
export const condition = v.union(...CONDITIONS.map((c) => v.literal(c)));

export const loanStatus = v.union(
  v.literal("requested"),
  v.literal("approved"),
  v.literal("declined"),
  v.literal("cancelled"),
  v.literal("expired"),
  v.literal("returned"),
);

export default defineSchema({
  users: defineTable({
    // Clerk identity. tokenIdentifier is "<issuer>|<subject>" and is the stable key.
    tokenIdentifier: v.string(),
    firstName: v.string(),
    // Role lives in Convex, never in client input or Clerk claims.
    role: v.union(v.literal("user"), v.literal("admin")),
    trustedLender: v.boolean(),
    // Track record, counted from real loans when they are returned.
    onTimeReturns: v.number(),
    lateReturns: v.number(),
    // Optional rough area shown before approval (e.g. "Near Elm Park").
    area: v.optional(v.string()),
    // Centre of the user's postal area (ZIP, UK district, Canadian FSA), rounded to ~1 km.
    // Used only to work out rough distances. Never shown to anyone else.
    location: v.optional(
      v.object({ country, lat: v.number(), lng: v.number(), label: v.string() }),
    ),
    // Miles or kilometres. Defaults by country (miles for US and UK, km for Canada).
    units: v.optional(units),
  }).index("by_token", ["tokenIdentifier"]),

  tools: defineTable({
    ownerId: v.id("users"),
    name: v.string(),
    category,
    condition,
    description: v.string(),
    // Lender rules
    maxDays: v.number(),
    includedItems: v.optional(v.string()),
    // Private: shown only to the owner and to a borrower whose request was approved.
    pickupNotes: v.optional(v.string()),
    paused: v.boolean(),
    // When it was first listed. Older rows fall back to _creationTime.
    listedAt: v.optional(v.number()),
    // Soft delete by an admin keeps loan history intact.
    removedAt: v.optional(v.number()),
    removedBy: v.optional(v.id("users")),
    removedReason: v.optional(v.string()),
  })
    .index("by_owner", ["ownerId"])
    .index("by_category", ["category"]),

  loans: defineTable({
    toolId: v.id("tools"),
    lenderId: v.id("users"),
    borrowerId: v.id("users"),
    // Calendar days, "YYYY-MM-DD", inclusive.
    startDate: v.string(),
    endDate: v.string(),
    status: loanStatus,
    message: v.optional(v.string()),
    // Rough distance between the two neighbors when the request was sent (rounded, see lib/geo.ts).
    approxKm: v.optional(v.number()),
    decidedAt: v.optional(v.number()),
    handedOverAt: v.optional(v.number()),
    returnedAt: v.optional(v.number()),
    returnedOnTime: v.optional(v.boolean()),
  })
    .index("by_tool", ["toolId"])
    .index("by_borrower", ["borrowerId"])
    .index("by_lender", ["lenderId"])
    .index("by_status_end", ["status", "endDate"]),

  reports: defineTable({
    loanId: v.id("loans"),
    reporterId: v.id("users"),
    kind: v.union(v.literal("damage"), v.literal("missing_parts"), v.literal("not_returned"), v.literal("other")),
    note: v.string(),
    status: v.union(v.literal("open"), v.literal("resolved")),
    resolvedAt: v.optional(v.number()),
    resolvedBy: v.optional(v.id("users")),
  })
    .index("by_loan", ["loanId"])
    .index("by_status", ["status"]),

  // Outbound webhook deliveries to n8n (Convex -> n8n), with retries.
  deliveries: defineTable({
    loanId: v.id("loans"),
    event: v.string(),
    // Unique per logical event, sent to n8n so it can deduplicate.
    idempotencyKey: v.string(),
    // Minimal payload, already serialized exactly as it is signed and sent.
    body: v.string(),
    status: v.union(v.literal("pending"), v.literal("delivered"), v.literal("failed")),
    attempts: v.number(),
    lastError: v.optional(v.string()),
    deliveredAt: v.optional(v.number()),
  })
    .index("by_key", ["idempotencyKey"])
    .index("by_loan", ["loanId"])
    .index("by_status", ["status"]),

  // Reminder results written back by n8n. One row per loan per day (idempotent).
  reminders: defineTable({
    loanId: v.id("loans"),
    reminderDate: v.string(),
    idempotencyKey: v.string(),
    status: v.union(v.literal("sent"), v.literal("failed")),
    runId: v.string(),
    updatedAt: v.number(),
  })
    .index("by_key", ["idempotencyKey"])
    .index("by_loan", ["loanId"]),

  // Failed n8n runs reported by the error workflow.
  workflowErrors: defineTable({
    workflow: v.string(),
    executionId: v.string(),
    node: v.optional(v.string()),
    message: v.string(),
    seenAt: v.number(),
  }).index("by_execution", ["executionId"]),
});
