// Send the notification. This is a mock: swap this node for an email/SMS/push node.
// Idempotent: each event key is handled once, even if Convex retries the delivery.
const e = $input.first().json;
if (!e.valid) return [{ json: { status: 401, body: { ok: false } } }];
if (e.duplicate) return [{ json: { status: 200, body: { ok: true, duplicate: true } } }];

const name = e.recipientFirstName || 'there';
const tool = e.toolName || 'a tool';
const dates = e.loan ? `${e.loan.startDate} to ${e.loan.endDate}` : '';
const text = {
  'request.created': `Hi ${name}, a neighbor asked to borrow your ${tool} (${dates}). Open LendLoop to answer.`,
  'request.approved': `Hi ${name}, good news: your request for the ${tool} (${dates}) was approved. Pickup details are in LendLoop.`,
  'request.declined': `Hi ${name}, your request for the ${tool} wasn't approved this time.`,
  'request.cancelled': `Hi ${name}, the request for the ${tool} (${dates}) was cancelled.`,
  'request.expired': `Hi ${name}, your request for the ${tool} expired without an answer.`,
  'loan.returned': `Hi ${name}, the ${tool} was marked as returned. Thanks for lending!`,
}[e.event];
if (!text) return [{ json: { status: 200, body: { ok: true, ignored: true } } }];

// Mock delivery: the message is returned in this execution only (success runs are not saved by default).
const store = $getWorkflowStaticData('global');
store.seen = store.seen || {};
store.seen[e.idempotencyKey] = Date.now();
// Keep the duplicate list small: forget keys older than 14 days.
const cutoff = Date.now() - 14 * 24 * 3600 * 1000;
for (const k of Object.keys(store.seen)) if (store.seen[k] < cutoff) delete store.seen[k];

return [{ json: { status: 200, body: { ok: true }, mockMessage: text, event: e.event } }];
