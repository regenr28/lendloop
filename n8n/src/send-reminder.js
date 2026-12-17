// Send a friendly reminder (mock). Swap for an email/SMS/push node.
// Returns one item per loan with the result to write back to Convex.
return $input.all().map((item) => {
  const l = item.json;
  const days = l.daysOverdue === 1 ? '1 day' : `${l.daysOverdue} days`;
  const message = `Hi ${l.borrower.firstName}, a friendly reminder: the ${l.tool.name} was due back ${days} ago. Please return it when you can.`;
  const sent = true; // a real channel would set this from its result
  return { json: { loanId: l.loanId, reminderDate: l.reminderDate, status: sent ? 'sent' : 'failed', mockMessage: message } };
});
