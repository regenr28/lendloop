// Sign the request for today's overdue loans. Secret: N8N_TO_CONVEX_SECRET environment variable.
return [{ json: { headers: llSign($env.N8N_TO_CONVEX_SECRET, 'GET', '/n8n/overdue-loans', '') } }];
