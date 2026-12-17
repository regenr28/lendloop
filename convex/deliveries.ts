import { v } from "convex/values";
import { internalAction, internalMutation, internalQuery } from "./_generated/server";
import { internal } from "./_generated/api";
import { signRequest } from "./lib/hmac";

export const MAX_ATTEMPTS = 5;
const TIMEOUT_MS = 10_000;

/** Backoff before attempt n+1: 30s, 1m, 2m, 4m. */
export function backoffMs(attempts: number): number {
  return 30_000 * 2 ** Math.max(0, attempts - 1);
}

export const get = internalQuery({
  args: { deliveryId: v.id("deliveries") },
  handler: (ctx, { deliveryId }) => ctx.db.get(deliveryId),
});

export const recordResult = internalMutation({
  args: {
    deliveryId: v.id("deliveries"),
    ok: v.boolean(),
    error: v.optional(v.string()),
  },
  handler: async (ctx, { deliveryId, ok, error }) => {
    const d = await ctx.db.get(deliveryId);
    if (!d || d.status === "delivered") return;
    const attempts = d.attempts + 1;
    if (ok) {
      await ctx.db.patch(deliveryId, { status: "delivered", attempts, deliveredAt: Date.now(), lastError: undefined });
      return;
    }
    if (attempts >= MAX_ATTEMPTS) {
      // Visible in Admin > Automation, where an admin can retry it.
      await ctx.db.patch(deliveryId, { status: "failed", attempts, lastError: error });
      console.error(JSON.stringify({ msg: "delivery_failed", deliveryId, attempts, error }));
      return;
    }
    await ctx.db.patch(deliveryId, { attempts, lastError: error });
    await ctx.scheduler.runAfter(backoffMs(attempts), internal.deliveries.send, { deliveryId });
  },
});

/** POST one signed event to the n8n webhook. Retries are scheduled by recordResult. */
export const send = internalAction({
  args: { deliveryId: v.id("deliveries") },
  handler: async (ctx, { deliveryId }) => {
    const d = await ctx.runQuery(internal.deliveries.get, { deliveryId });
    if (!d || d.status !== "pending") return;

    const url = process.env.N8N_WEBHOOK_URL;
    const secret = process.env.CONVEX_TO_N8N_SECRET;
    if (!url || !secret) {
      await ctx.runMutation(internal.deliveries.recordResult, {
        deliveryId,
        ok: false,
        error: "n8n webhook is not configured",
      });
      return;
    }

    let ok = false;
    let error: string | undefined;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const headers = await signRequest(secret, {
        method: "POST",
        path: new URL(url).pathname,
        body: d.body,
      });
      const res = await fetch(url, {
        method: "POST",
        headers: {
          ...headers,
          "content-type": "application/json",
          "x-lendloop-idempotency-key": d.idempotencyKey,
        },
        body: d.body,
        signal: controller.signal,
      });
      ok = res.ok;
      if (!ok) error = `n8n answered ${res.status}`;
    } catch (e) {
      error = e instanceof Error && e.name === "AbortError" ? "timed out" : "network error";
    } finally {
      clearTimeout(timer);
    }
    console.log(JSON.stringify({ msg: "delivery_attempt", deliveryId, event: d.event, ok, error }));
    await ctx.runMutation(internal.deliveries.recordResult, { deliveryId, ok, error });
  },
});
