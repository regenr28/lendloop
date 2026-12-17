// Verify the HMAC signature on a loan event from Convex, then check it isn't a repeat.
// Secret: CONVEX_TO_N8N_SECRET environment variable (never stored in this workflow).
const item = $input.first();
const headers = item.json.headers || {};
let raw = '';
try {
  raw = (await this.helpers.getBinaryDataBuffer(0, 'data')).toString('utf8');
} catch (e) {
  raw = Buffer.from((item.binary && item.binary.data && item.binary.data.data) || '', 'base64').toString('utf8');
}
const result = llVerify(
  $env.CONVEX_TO_N8N_SECRET,
  headers,
  'POST',
  ['/webhook/lendloop-loan-events', '/webhook-test/lendloop-loan-events'],
  raw,
);
if (!result.ok) {
  // Only the reason is kept. Nothing from the request body is stored.
  return [{ json: { valid: false, reason: result.reason } }];
}
let event;
try {
  event = JSON.parse(raw);
} catch (e) {
  return [{ json: { valid: false, reason: 'bad_json' } }];
}
const key = String(event.idempotencyKey || headers['x-lendloop-idempotency-key'] || '');
const seen = $getWorkflowStaticData('global').seen || {};
return [{
  json: {
    valid: true,
    duplicate: Boolean(key && seen[key]),
    idempotencyKey: key,
    event: event.event,
    loan: event.loan,
    recipientFirstName: event.recipient && event.recipient.firstName,
    toolName: event.tool && event.tool.name,
  },
}];
