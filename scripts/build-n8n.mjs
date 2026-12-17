// Builds n8n/workflows/*.json from the tested sources in n8n/src.
// Run: node scripts/build-n8n.mjs   (CI checks the committed files are up to date)
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const src = (f) => readFileSync(join("n8n/src", f), "utf8").trimEnd();
const lib = src("lib.js");
const code = (f, withLib = true) => (withLib ? `${lib}\n\n${src(f)}\n` : `${src(f)}\n`);

const ERROR_WF = "lendloopErrors01";
const settings = { executionOrder: "v1", errorWorkflow: ERROR_WF, saveDataSuccessExecution: "none", saveManualExecutions: false };
const retry = { retryOnFail: true, maxTries: 4, waitBetweenTries: 5000 };

const codeNode = (id, name, file, position, withLib = true) => ({
  id, name, type: "n8n-nodes-base.code", typeVersion: 2, position,
  parameters: { jsCode: code(file, withLib) },
});
const signedHeaders = [
  { name: "x-lendloop-timestamp", value: "={{ $json.headers['x-lendloop-timestamp'] }}" },
  { name: "x-lendloop-request-id", value: "={{ $json.headers['x-lendloop-request-id'] }}" },
  { name: "x-lendloop-signature", value: "={{ $json.headers['x-lendloop-signature'] }}" },
];
const signedPost = (id, name, path, position) => ({
  id, name, type: "n8n-nodes-base.httpRequest", typeVersion: 4.2, position, ...retry,
  parameters: {
    method: "POST",
    url: `={{ $env.CONVEX_SITE_URL }}${path}`,
    sendHeaders: true,
    headerParameters: { parameters: signedHeaders },
    sendBody: true,
    contentType: "raw",
    rawContentType: "application/json",
    body: "={{ $json.rawBody }}",
    options: { timeout: 10000 },
  },
});
const link = (...names) =>
  Object.fromEntries(names.slice(0, -1).map((n, i) => [n, { main: [[{ node: names[i + 1], type: "main", index: 0 }]] }]));

const workflows = {
  "1-loan-request-notifications.json": {
    id: "lendloopRequest1",
    name: "LendLoop: loan request notifications",
    active: false,
    settings,
    nodes: [
      {
        id: "a1", name: "Loan event from Convex", type: "n8n-nodes-base.webhook", typeVersion: 2.2, position: [0, 0],
        webhookId: "7d4a3c1e-5b2f-4f0a-9c8e-1a2b3c4d5e6f",
        parameters: { httpMethod: "POST", path: "lendloop-loan-events", responseMode: "responseNode", options: { rawBody: true } },
      },
      codeNode("a2", "Verify signature", "verify-loan-event.js", [240, 0]),
      codeNode("a3", "Send notification (mock)", "notify.js", [480, 0], false),
      {
        id: "a4", name: "Reply to Convex", type: "n8n-nodes-base.respondToWebhook", typeVersion: 1.5, position: [720, 0],
        parameters: { respondWith: "json", responseBody: "={{ JSON.stringify($json.body) }}", options: { responseCode: "={{ $json.status }}" } },
      },
    ],
    connections: link("Loan event from Convex", "Verify signature", "Send notification (mock)", "Reply to Convex"),
  },
  "2-daily-overdue-reminders.json": {
    id: "lendloopOverdue1",
    name: "LendLoop: daily overdue reminders",
    active: false,
    settings,
    nodes: [
      {
        id: "b1", name: "Every day at 9:00", type: "n8n-nodes-base.scheduleTrigger", typeVersion: 1.2, position: [0, 0],
        parameters: { rule: { interval: [{ field: "days", triggerAtHour: 9 }] } },
      },
      codeNode("b2", "Sign request", "sign-overdue-fetch.js", [220, 0]),
      {
        id: "b3", name: "Get overdue loans", type: "n8n-nodes-base.httpRequest", typeVersion: 4.2, position: [440, 0], ...retry,
        parameters: {
          method: "GET",
          url: "={{ $env.CONVEX_SITE_URL }}/n8n/overdue-loans",
          sendHeaders: true,
          headerParameters: { parameters: signedHeaders },
          options: { timeout: 10000 },
        },
      },
      codeNode("b4", "One item per loan", "split-loans.js", [660, 0], false),
      codeNode("b5", "Send reminder (mock)", "send-reminder.js", [880, 0], false),
      codeNode("b6", "Sign write-back", "sign-reminder-writeback.js", [1100, 0]),
      signedPost("b7", "Save result in Convex", "/n8n/reminders", [1320, 0]),
    ],
    connections: link("Every day at 9:00", "Sign request", "Get overdue loans", "One item per loan", "Send reminder (mock)", "Sign write-back", "Save result in Convex"),
  },
  "3-error-handler.json": {
    id: ERROR_WF,
    name: "LendLoop: error handler",
    active: false,
    settings: { executionOrder: "v1", saveManualExecutions: false },
    nodes: [
      { id: "c1", name: "When a LendLoop workflow fails", type: "n8n-nodes-base.errorTrigger", typeVersion: 1, position: [0, 0], parameters: {} },
      codeNode("c2", "Sign error report", "sign-error-report.js", [240, 0]),
      signedPost("c3", "Report to Convex", "/n8n/workflow-errors", [480, 0]),
    ],
    connections: link("When a LendLoop workflow fails", "Sign error report", "Report to Convex"),
  },
};

const check = process.argv.includes("--check");
let stale = false;
for (const [file, wf] of Object.entries(workflows)) {
  const out = JSON.stringify({ ...wf, pinData: {}, meta: { templateCredsSetupCompleted: true } }, null, 2) + "\n";
  const path = join("n8n/workflows", file);
  if (check) {
    let cur = "";
    try { cur = readFileSync(path, "utf8"); } catch {}
    if (cur !== out) { stale = true; console.error(`${path} is out of date. Run: node scripts/build-n8n.mjs`); }
  } else {
    writeFileSync(path, out);
    console.log(`wrote ${path}`);
  }
}
if (stale) process.exit(1);
