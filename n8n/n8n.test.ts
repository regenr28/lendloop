// @vitest-environment node
/**
 * Runs the exact Code-node JavaScript from the exported n8n workflows in a sandbox
 * and checks it against the Convex side of the signing scheme (convex/lib/hmac.ts).
 */
import { readFileSync } from "node:fs";
import { createHmac } from "node:crypto";
import vm from "node:vm";
import { describe, expect, it } from "vitest";
import { signRequest, verifyRequest } from "../convex/lib/hmac";

const C2N = "c".repeat(40) + "-convex-to-n8n";
const N2C = "n".repeat(40) + "-n8n-to-convex";

type Item = { json: Record<string, unknown>; binary?: Record<string, { data: string }> };
const wf = (f: string) => JSON.parse(readFileSync(`n8n/workflows/${f}`, "utf8"));
const nodeCode = (f: string, name: string): string => wf(f).nodes.find((n: { name: string }) => n.name === name).parameters.jsCode;

async function runCode(code: string, items: Item[], staticData: Record<string, unknown> = {}) {
  const ctx = vm.createContext({
    $input: { first: () => items[0], all: () => items },
    $env: { CONVEX_TO_N8N_SECRET: C2N, N8N_TO_CONVEX_SECRET: N2C },
    $execution: { id: "991" },
    $getWorkflowStaticData: () => staticData,
    Buffer,
    TextEncoder,
    DataView,
    Uint8Array,
  });
  const helpers = { getBinaryDataBuffer: async () => Buffer.from(items[0].binary!.data.data, "base64") };
  const fn = vm.runInContext(`(async function () {\n${code}\n})`, ctx) as (this: unknown) => Promise<Item[]>;
  return fn.call({ helpers });
}

const headersObj = (h: Record<string, string>) => ({ get: (k: string) => h[k.toLowerCase()] ?? null });

describe("n8n Code nodes", () => {
  it("pure-JS HMAC matches Node's crypto for many lengths", async () => {
    const code = nodeCode("2-daily-overdue-reminders.json", "Sign request");
    const lib = code.slice(0, code.indexOf("// ---- end of signing helpers ----"));
    const ctx = vm.createContext({ TextEncoder, DataView, Uint8Array });
    vm.runInContext(lib, ctx);
    for (const len of [0, 1, 55, 56, 63, 64, 65, 119, 1000]) {
      const msg = "é".repeat(len);
      for (const key of [C2N, "k".repeat(200)]) {
        const want = createHmac("sha256", key).update(msg).digest("hex");
        expect(vm.runInContext(`llHmacHex(${JSON.stringify(key)}, ${JSON.stringify(msg)})`, ctx)).toBe(want);
      }
    }
  });

  const F1 = "1-loan-request-notifications.json";
  const event = async (body: string, path = "/webhook/lendloop-loan-events", secret = C2N) => {
    const headers = await signRequest(secret, { method: "POST", path, body });
    return { json: { headers, body: JSON.parse(body) }, binary: { data: { data: Buffer.from(body).toString("base64") } } };
  };
  const body = JSON.stringify({
    event: "request.created",
    idempotencyKey: "loan1:request.created",
    loan: { id: "loan1", status: "requested", startDate: "2026-12-10", endDate: "2026-12-12" },
    recipient: { id: "u1", firstName: "Maya" },
    tool: { name: "Cordless drill" },
  });

  it("accepts a request signed by Convex and sends one notification per event", async () => {
    const store: Record<string, unknown> = {};
    const verify = nodeCode(F1, "Verify signature");
    const notify = nodeCode(F1, "Send notification (mock)");
    const first = await runCode(verify, [await event(body)], store);
    expect(first[0].json).toMatchObject({ valid: true, duplicate: false, recipientFirstName: "Maya" });
    const sent = await runCode(notify, first, store);
    expect(sent[0].json).toMatchObject({ status: 200, body: { ok: true } });
    expect(String(sent[0].json.mockMessage)).toContain("Cordless drill");

    // Convex retries the same event: verified again, but not sent twice.
    const again = await runCode(verify, [await event(body)], store);
    expect(again[0].json.duplicate).toBe(true);
    const second = await runCode(notify, again, store);
    expect(second[0].json).toMatchObject({ status: 200, body: { duplicate: true } });
  });

  it("also accepts the test webhook path", async () => {
    const out = await runCode(nodeCode(F1, "Verify signature"), [await event(body, "/webhook-test/lendloop-loan-events")]);
    expect(out[0].json.valid).toBe(true);
  });

  it("rejects a wrong secret, a changed body and a different path", async () => {
    const verify = nodeCode(F1, "Verify signature");
    const wrong = await runCode(verify, [await event(body, undefined, "x".repeat(40))]);
    expect(wrong[0].json).toEqual({ valid: false, reason: "bad_signature" });

    const tampered = await event(body);
    tampered.binary.data.data = Buffer.from(body.replace("Maya", "Eve")).toString("base64");
    expect((await runCode(verify, [tampered]))[0].json.valid).toBe(false);

    const otherPath = await runCode(verify, [await event(body, "/webhook/something-else")]);
    expect(otherPath[0].json.valid).toBe(false);

    const unsigned = await runCode(verify, [{ json: { headers: {} }, binary: { data: { data: "" } } }]);
    expect(unsigned[0].json.reason).toBe("missing_headers");
    const reply = await runCode(nodeCode(F1, "Send notification (mock)"), unsigned);
    expect(reply[0].json.status).toBe(401);
  });

  it("rejects an old signature (replay outside 5 minutes)", async () => {
    const headers = await signRequest(C2N, { method: "POST", path: "/webhook/lendloop-loan-events", body, now: Date.now() - 6 * 60_000 });
    const out = await runCode(nodeCode(F1, "Verify signature"), [
      { json: { headers }, binary: { data: { data: Buffer.from(body).toString("base64") } } },
    ]);
    expect(out[0].json.reason).toBe("stale");
  });

  const F2 = "2-daily-overdue-reminders.json";
  it("signs requests that Convex accepts (fetch and write-back)", async () => {
    const [fetchItem] = await runCode(nodeCode(F2, "Sign request"), [{ json: {} }]);
    const ok = await verifyRequest(N2C, {
      method: "GET", path: "/n8n/overdue-loans", body: "", headers: headersObj(fetchItem.json.headers as Record<string, string>),
    });
    expect(ok.ok).toBe(true);

    const loans = await runCode(nodeCode(F2, "One item per loan"), [{ json: { loans: [
      { loanId: "l1", reminderDate: "2026-12-08", borrower: { id: "u", firstName: "Sam" }, tool: { name: "Tent" }, dueDate: "2026-12-06", daysOverdue: 2 },
    ] } }]);
    const sent = await runCode(nodeCode(F2, "Send reminder (mock)"), loans);
    expect(sent[0].json).toMatchObject({ loanId: "l1", status: "sent" });
    const [wb] = await runCode(nodeCode(F2, "Sign write-back"), sent);
    expect(JSON.parse(String(wb.json.rawBody))).toEqual({ loanId: "l1", reminderDate: "2026-12-08", status: "sent", runId: "991" });
    const res = await verifyRequest(N2C, {
      method: "POST", path: "/n8n/reminders", body: String(wb.json.rawBody), headers: headersObj(wb.json.headers as Record<string, string>),
    });
    expect(res.ok).toBe(true);
  });

  it("an empty overdue list ends the run with no items", async () => {
    expect(await runCode(nodeCode(F2, "One item per loan"), [{ json: { loans: [] } }])).toEqual([]);
  });

  it("error reports are signed and carry no item data", async () => {
    const [item] = await runCode(nodeCode("3-error-handler.json", "Sign error report"), [{ json: {
      workflow: { name: "LendLoop: daily overdue reminders" },
      execution: { id: "77", lastNodeExecuted: "Get overdue loans", error: { message: "x".repeat(900) } },
    } }]);
    const sent = JSON.parse(String(item.json.rawBody));
    expect(Object.keys(sent).sort()).toEqual(["executionId", "message", "node", "workflow"]);
    expect(sent.message.length).toBe(300);
    const res = await verifyRequest(N2C, {
      method: "POST", path: "/n8n/workflow-errors", body: String(item.json.rawBody), headers: headersObj(item.json.headers as Record<string, string>),
    });
    expect(res.ok).toBe(true);
  });
});

describe("exported workflow files", () => {
  const files = ["1-loan-request-notifications.json", "2-daily-overdue-reminders.json", "3-error-handler.json"];
  it("contain no secrets, only references to environment variables", () => {
    for (const f of files) {
      const text = readFileSync(`n8n/workflows/${f}`, "utf8");
      expect(text).not.toMatch(/c{20}|n{20}/);
      expect(text).not.toMatch(/sk_(test|live)_|whsec_|AKIA[0-9A-Z]{16}/);
    }
  });
  it("send failures to the error handler and retry HTTP calls", () => {
    for (const f of files.slice(0, 2)) expect(wf(f).settings.errorWorkflow).toBe(wf(files[2]).id);
    for (const f of files) {
      for (const n of wf(f).nodes.filter((n: { type: string }) => n.type === "n8n-nodes-base.httpRequest")) {
        expect(n.retryOnFail).toBe(true);
        expect(n.maxTries).toBeGreaterThanOrEqual(3);
      }
    }
  });
});
