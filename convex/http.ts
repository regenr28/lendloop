import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import type { ActionCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import { verifyRequest } from "./lib/hmac";

const MAX_BODY = 16 * 1024;
const json = (status: number, data: unknown) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

/** Verify an n8n -> Convex request. Returns the raw body, or an error Response. */
async function verified(req: Request, path: string): Promise<{ body: string } | Response> {
  const body = req.method === "GET" ? "" : await req.text();
  if (body.length > MAX_BODY) return json(413, { error: "too_large" });
  const result = await verifyRequest(process.env.N8N_TO_CONVEX_SECRET, {
    method: req.method,
    path,
    body,
    headers: req.headers,
  });
  if (!result.ok) {
    // Log the reason, never the headers or body.
    console.warn(JSON.stringify({ msg: "signature_rejected", path, reason: result.reason }));
    return json(result.reason === "no_secret" ? 503 : 401, { error: "unauthorized" });
  }
  return { body };
}

function parse<T>(body: string, check: (x: unknown) => x is T): T | null {
  try {
    const data: unknown = JSON.parse(body);
    return check(data) ? data : null;
  } catch {
    return null;
  }
}

const str = (x: unknown, max = 200): x is string => typeof x === "string" && x.length > 0 && x.length <= max;

const http = httpRouter();

http.route({
  path: "/n8n/overdue-loans",
  method: "GET",
  handler: httpAction(async (ctx: ActionCtx, req) => {
    const v = await verified(req, "/n8n/overdue-loans");
    if (v instanceof Response) return v;
    return json(200, await ctx.runQuery(internal.n8n.overdueLoans, {}));
  }),
});

type ReminderBody = { loanId: string; reminderDate: string; status: "sent" | "failed"; runId: string };
const isReminder = (x: unknown): x is ReminderBody => {
  const o = x as Record<string, unknown>;
  return (
    !!o &&
    str(o.loanId, 64) &&
    str(o.reminderDate, 10) &&
    (o.status === "sent" || o.status === "failed") &&
    str(o.runId, 100)
  );
};

http.route({
  path: "/n8n/reminders",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    const v = await verified(req, "/n8n/reminders");
    if (v instanceof Response) return v;
    const data = parse(v.body, isReminder);
    if (!data) return json(400, { error: "bad_request" });
    const result = await ctx.runMutation(internal.n8n.recordReminder, data);
    return json(result.ok ? 200 : 422, result);
  }),
});

type ErrorBody = { workflow: string; executionId: string; node?: string; message: string };
const isError = (x: unknown): x is ErrorBody => {
  const o = x as Record<string, unknown>;
  return (
    !!o && str(o.workflow) && str(o.executionId, 100) && str(o.message, 2000) && (o.node === undefined || str(o.node))
  );
};

http.route({
  path: "/n8n/workflow-errors",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    const v = await verified(req, "/n8n/workflow-errors");
    if (v instanceof Response) return v;
    const data = parse(v.body, isError);
    if (!data) return json(400, { error: "bad_request" });
    return json(200, await ctx.runMutation(internal.n8n.recordWorkflowError, data));
  }),
});

export default http;
