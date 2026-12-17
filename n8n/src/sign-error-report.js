// Report a failed workflow run to Convex (shown on the Admin > Automation tab).
// Only the workflow name, step and a short error message are sent. No item data.
const e = $input.first().json;
const executionId = String((e.execution && e.execution.id) || `trigger-${Date.now()}`);
const message = String(
  (e.execution && e.execution.error && e.execution.error.message) ||
  (e.trigger && e.trigger.error && e.trigger.error.message) ||
  'Unknown error',
).slice(0, 300);
const body = { workflow: String((e.workflow && e.workflow.name) || 'unknown').slice(0, 100), executionId, message };
const node = e.execution && e.execution.lastNodeExecuted;
if (node) body.node = String(node).slice(0, 100);
const rawBody = JSON.stringify(body);
return [{ json: { rawBody, headers: llSign($env.N8N_TO_CONVEX_SECRET, 'POST', '/n8n/workflow-errors', rawBody) } }];
