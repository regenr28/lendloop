// Sign each write-back. The body is sent byte-for-byte as signed.
// Idempotent on the Convex side: one row per loan per day, and "sent" is never downgraded.
return $input.all().map((item) => {
  const rawBody = JSON.stringify({
    loanId: item.json.loanId,
    reminderDate: item.json.reminderDate,
    status: item.json.status,
    runId: String($execution.id),
  });
  return { json: { rawBody, headers: llSign($env.N8N_TO_CONVEX_SECRET, 'POST', '/n8n/reminders', rawBody) } };
});
