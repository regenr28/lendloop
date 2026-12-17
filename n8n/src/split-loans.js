// One item per overdue loan. An empty list ends the run quietly.
const loans = ($input.first().json.loans || []);
return loans.map((loan) => ({ json: loan }));
