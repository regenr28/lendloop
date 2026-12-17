# LendLoop

A neighborhood tool-lending board. Neighbors list tools they rarely use, others ask to borrow them for a few days, and the lender approves every request. Two n8n workflows send the notifications and the daily overdue reminders.

**Stack:** Next.js 16 (App Router) · TypeScript · Clerk (sign-in) · Convex (data, rules, HTTP endpoints) · n8n 2.x (self-hosted in Docker) · optional Amazon Bedrock helper.

- [Quick start](#quick-start)
- [Environment variables](#environment-variables)
- [Architecture](#architecture)
- [The n8n workflows](#the-n8n-workflows)
- [Security and data-minimization decisions](#security-and-data-minimization-decisions)
- [Tests and CI](#tests-and-ci)
- [Moving to Convex Cloud](#moving-to-convex-cloud)
- [Running this in production](PRODUCTION.md)

---

## What you can do

**Without signing in:** see the tagline, how it works, and the tools that are available right now, newest first (name, category and "Listed 3 days ago" only: no owner details, no location), straight from Convex. The "Sign in to lend or borrow" button opens Clerk.

**Signed in:**

| Screen | What it does |
|---|---|
| **All tools** | Every listed tool with its availability (Available, On loan, Paused), rough distance ("About 4 mi") and when it was listed. Filter by category and by distance (1 km up to 80 km, or 1 mi up to 50 mi), sort by available, nearest or newest. Set your area with a ZIP/postcode or "Use my location" (US, UK, Canada), and switch miles/km. Open one to see its condition, what's included, the longest loan the lender allows, booked dates, and the request form. |
| **My listings** | List, edit, pause and delete your own tools. Set your ZIP/postcode area (used only for distances) and a rough area name (shown to borrowers before you approve). |
| **My requests** | Your borrowing: status, cancel while waiting, pickup details once approved, report a problem, and automation activity ("Reminder sent 2 days ago"). |
| **Incoming requests** | Requests for your tools with the borrower's track record and rough distance (with a "Far away" warning at 50 km / 30 mi or more). Approve, decline, mark handed over, mark returned ("all good" or "something's wrong"). |
| **Admin** (admins only) | All loans and open problem reports, remove or restore any listing (with a reason), mark a neighbor as **Trusted Lender**, and automation health: failed deliveries (with Retry), reminders and n8n errors. |

**Lending rules** (all enforced in Convex, not just the UI):

- A request must fit the tool's longest-loan limit, start within 90 days and not overlap an approved loan. Approving one request declines the others for the same days.
- **Trust ladder:** until someone has returned one tool on time, they can have only one open or active loan at a time.
- Pickup details are private until the lender approves, and then only the borrower sees them.
- **Far requests** (rounded distance 50 km / about 30 mi or more): both sides see "Far away, about 45 mi". Only borrowers with 3+ on-time returns and no open problem reports can ask, and the loan is 3 days at most. The lender still decides. If the lender has set an area, the borrower must set one too before asking, so the rule can't be skipped.
- Requests nobody answers expire after 48 hours (an hourly Convex cron).
- On-time and late returns build each neighbor's track record. A "something's wrong" return creates a report for the admins.

---

## Quick start

You need **Docker Desktop**, **Node.js 22.12+ (24 LTS recommended)** and a free **Clerk** account. Everything else runs on your computer.

### 1. Create the Clerk app (5 minutes, one time)

1. In the [Clerk dashboard](https://dashboard.clerk.com), create an application (Email and Google sign-in work well).
2. Connect Clerk with Convex: open <https://dashboard.clerk.com/apps/setup/convex>, pick your application and the **Development** instance, and enable the integration (status shows **Enabled**). This adds `aud: "convex"` to Clerk's session token, which Convex checks. (Older dashboards: **JWT templates → New template → Convex**, keep the name `convex`. Either works.)
3. Keep the **API keys** page open: you need the publishable key, the secret key and the **Frontend API URL**.

### 2. Run the setup script

```bash
./scripts/setup.sh
```

It asks for the three Clerk values (the secret key is typed hidden), then:

- writes `.env` with freshly generated signing secrets (64 random hex characters each) and `secrets/` for n8n's own keys, all readable only by you;
- starts self-hosted Convex, its dashboard and n8n with `docker compose`;
- creates the Convex admin key, stores the server-side settings in Convex, deploys the functions and adds demo tools;
- imports and publishes the three n8n workflows.

Running it again is safe: it keeps what already exists.

### 3. Start the app

```bash
npm run dev
```

Open <http://localhost:3000> and sign in. Then make yourself an admin (this only works from the command line, never from the app):

```bash
npx convex run admin:promoteNewestMember
```

To try the whole flow, sign in with a second account in a private window: list a tool with one account, request it with the other, approve it, then mark it returned. Each step shows up as automation activity on the loan. n8n keeps only failed runs by default (data minimization); to watch every run while testing, set `EXECUTIONS_DATA_SAVE_ON_SUCCESS: all` in `docker-compose.yml` and run `docker compose up -d`.

**To try distances:** on **All tools**, enter the New York ZIP `10001` (or press "Use my location" if you're near NYC). The demo neighbors are spread around the city: Sam about 1 mi away, Maya and Lina about 3 to 4 mi, Dev about 15 mi, Priya about 30 mi and Tom about 45 mi (both "Far away"), and Rosa in Philadelphia, about 85 mi, who only shows with "Any distance". A new account has no on-time returns yet, so asking for Priya's or Tom's tools shows the far-request rule. A UK postcode (e.g. `SW1A 1AA`) or a Canadian one (e.g. `M5V 2T6`) works too, and switches the default units.

| Service | Address |
|---|---|
| App | <http://localhost:3000> |
| n8n (create your n8n login the first time) | <http://localhost:5678> |
| Convex dashboard (admin key is in `.env.local`) | <http://localhost:6791> |

All Docker ports are bound to `127.0.0.1`, so nothing is reachable from your network.

**To test the overdue workflow without waiting a day:** in the Convex dashboard, change an approved loan's `endDate` to a past date, then open the "daily overdue reminders" workflow in n8n and click **Execute workflow**. The loan's activity shows "Overdue reminder sent" within a second, and running it again the same day sends nothing new.

---

## Environment variables

Secrets live in exactly one place each, and none are committed (`.env*` and `secrets/` are git-ignored; only `.env.example` is tracked).

| Variable | Lives in | Purpose |
|---|---|---|
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | `.env` (app) | Clerk publishable key. Public by design. |
| `CLERK_SECRET_KEY` | `.env` (app) | Clerk server key, used by the Next.js proxy and API route. |
| `CLERK_JWT_ISSUER_DOMAIN` | Convex env | Clerk Frontend API URL. Convex only trusts tokens from this issuer. |
| `NEXT_PUBLIC_CONVEX_URL` | `.env` (app) | Where the browser reaches Convex (`http://127.0.0.1:3210` locally). |
| `CONVEX_SELF_HOSTED_URL`, `CONVEX_SELF_HOSTED_ADMIN_KEY` | `.env.local` (CLI only) | Lets the `npx convex` command line deploy to the local backend. |
| `CONVEX_INSTANCE_SECRET` | `.env` → Convex container | Secret the self-hosted backend derives its admin keys from. |
| `CONVEX_TO_N8N_SECRET` | Convex env + n8n container | Signs webhooks Convex sends to n8n. |
| `N8N_TO_CONVEX_SECRET` | Convex env + n8n container | Signs requests n8n sends to Convex. A different secret per direction. |
| `N8N_WEBHOOK_URL` | Convex env | `http://n8n:5678/webhook/lendloop-loan-events` (the Docker network name). |
| `CONVEX_SITE_URL` | n8n container | `http://backend:3211`, where Convex HTTP actions live. |
| `secrets/n8n_encryption_key`, `secrets/n8n_runners_token` | files, mounted as Docker secrets | n8n's credential-encryption key and task-runner token. Read from files, so Code nodes can't see them through `$env`. |
| `AWS_REGION`, `BEDROCK_MODEL_ID` | `.env` (app, optional) | Turns on the "Suggest the details for me" helper. Leave empty to hide it. AWS credentials come from the normal AWS chain (SSO, profile, IAM role), never from this repo. |
| `TZ` | `.env` | Time zone for the 9:00 reminder run. |

Convex env values are set with `npx convex env set NAME value` (the setup script does this). They live inside Convex and never reach the browser.

---

## Architecture

```mermaid
flowchart LR
  B[Browser<br/>Next.js app] -- "Clerk session" --> C[Clerk]
  B -- "queries / mutations<br/>+ Clerk JWT (WebSocket)" --> X[(Convex<br/>data + rules)]
  X -- "signed webhook<br/>HMAC, retries" --> N1[n8n: loan request<br/>notifications]
  N2[n8n: daily overdue<br/>reminders] -- "signed GET overdue loans" --> X
  N2 -- "signed POST result<br/>(idempotent)" --> X
  N1 & N2 -. "on failure" .-> N3[n8n: error handler]
  N3 -- "signed POST error" --> X
  B -- "tool name only" --> A["/api/listing-helper<br/>(optional)"] --> BR[Amazon Bedrock]
```

**Why this shape.** Convex is the single source of truth and the only place rules are enforced. Next.js renders the UI and holds no business logic: every screen subscribes to Convex queries, so changes made by the other person (an approval, a reminder) appear live without a refresh. n8n is the integration layer: it never touches the database directly, only signed HTTP endpoints that do one narrow thing each.

**Code map**

```
convex/
  schema.ts            tables and indexes (users, tools, loans, reports, deliveries, reminders, workflowErrors)
  lib/auth.ts          requireUser / requireAdmin / requireOwnTool / requireLoanParty
  lib/hmac.ts          signing scheme shared with n8n
  tools.ts loans.ts    listing and loan rules (the state machine lives in loans.ts)
  reports.ts admin.ts  problem reports, admin-only functions
  deliveries.ts        outbox: signed webhook to n8n with backoff and retry
  http.ts n8n.ts       the three signed endpoints n8n calls
  crons.ts             hourly expiry of unanswered requests
src/app/
  page.tsx             public page
  (app)/…              signed-in screens (tools, listings, requests, incoming, admin)
  api/listing-helper/  optional Bedrock helper
src/proxy.ts           Clerk middleware: signed-in pages need a session
n8n/src/*.js           Code-node sources (tested) → scripts/build-n8n.mjs → n8n/workflows/*.json
scripts/setup.sh       one-command local setup
```

**Loan states**

```mermaid
stateDiagram-v2
  [*] --> requested
  requested --> approved: lender approves
  requested --> declined: lender declines, or another request for the same days is approved
  requested --> cancelled: borrower cancels, or an admin removes the listing
  requested --> expired: no answer in 48 h, or the start date passed
  approved --> returned: lender marks it returned (all good / problem reported)
```

**Roles (RBAC).** Every Convex function starts with an explicit check from `convex/lib/auth.ts`: signed in (`requireUser`), owns this tool (`requireOwnTool`), is a party to this loan (`requireLoanParty`, and then lender-only or borrower-only actions are checked), or is an admin (`requireAdmin`). The user's identity always comes from the verified Clerk token, never from arguments. Roles are stored in Convex, not in Clerk metadata the client could influence, and there is no public function that changes a role: `admin:setRole` and `admin:promoteNewestMember` are internal and need the deployment admin key. Tests cover each rule (see below).

---

## The n8n workflows

Exported JSON is in [`n8n/workflows/`](n8n/workflows). The Code-node JavaScript is kept as normal files in [`n8n/src/`](n8n/src) and assembled by `npm run n8n:build`, so it can be reviewed and tested; CI fails if the JSON and the sources drift apart.

### 1. Loan request notifications (webhook)

`Loan event from Convex` (Webhook, raw body) → `Verify signature` → `Send notification (mock)` → `Reply to Convex`

- Convex sends an event when a request is created, approved, declined, cancelled or expires, and when a tool is returned.
- The payload carries only what a message needs: event name, opaque ids, the recipient's **first name**, the tool name, the dates and the new status. No emails, addresses, pickup notes or messages.
- The signature is checked on the exact raw bytes. Wrong secret, changed body, other path or older than 5 minutes → `401`, and only the reason is kept.
- The notification is a logged mock (swap the node for email, Slack or SMS). Each event key is handled once, so a retried delivery replies `200 duplicate` instead of notifying twice.

**Convex side (outbox).** Changing a loan and queueing its event happen in the same transaction, so an event is never lost and never sent for a change that didn't happen. A scheduled action delivers it with a 10-second timeout and retries after 30 s, 1, 2 and 4 minutes. After 5 failed attempts it is marked failed and shows on **Admin → Automation** with a Retry button.

### 2. Daily overdue reminders (schedule)

`Every day at 9:00` → `Sign request` → `Get overdue loans` (signed GET, retries) → `One item per loan` → `Send reminder (mock)` → `Sign write-back` → `Save result in Convex` (signed POST, retries)

- Convex returns only loans that are overdue and **not already reminded today**, with first name, tool name and dates.
- The write-back is idempotent: Convex keys it by `loanId:date`, so retries or a second run on the same day update one row, and a `sent` status is never downgraded to `failed`.
- Both people then see "Overdue reminder sent" in the loan's activity.

### 3. Error handler

Both workflows name it as their **error workflow**. When any run fails (after the HTTP retries), it sends a signed report (workflow name, failed step, a short message and no item data) to Convex, where it appears on **Admin → Automation**. Failures are never silent: undelivered webhooks show there too.

### The signing scheme (both directions)

```
signed string = v1.{timestamp}.{requestId}.{METHOD}.{path}.{raw body}
headers       = x-lendloop-timestamp, x-lendloop-request-id, x-lendloop-signature: v1=<HMAC-SHA256 hex>
```

- A separate 64-hex-character secret per direction, so a leaked n8n secret can't forge Convex events and vice versa.
- Method and path are signed, so a signature for one endpoint can't be replayed on another.
- Requests older than 5 minutes are rejected, comparison is constant-time, and bodies over 16 KB are refused.
- Everything a valid request can trigger is idempotent, so replaying a captured request within the window changes nothing. That's why there is no nonce table: n8n's own retries resend identical headers and must succeed.
- The n8n side uses a small pure-JavaScript HMAC, so Code nodes need no extra modules. Tests prove it matches Node's crypto and the Convex implementation byte for byte.

**Where the secrets live in n8n.** The two signing secrets are environment variables on the n8n container, read in Code nodes as `$env.…` (so `N8N_BLOCK_ENV_ACCESS_IN_NODE=false`). To keep that safe, the container's environment holds nothing else sensitive: n8n's encryption key and runner token are passed as files. The exported JSON contains only the variable names, and a test checks it for anything that looks like a key.

---

## Security and data-minimization decisions

**Data we keep.** First name only: no email, phone or full name is copied from Clerk into Convex. Location is the centre of the user's postal area (a US ZIP, a UK district like "SW1A", a Canadian FSA like "M5V"), rounded to 0.01 degrees (about 1 km): never an address or raw GPS. "Use my location" rounds in the browser before anything is sent, and the server only ever stores the matching area's centre. Other people see a rounded distance ("Under 1 mi", "About 4 mi", nearest 5 km past 10 km), never coordinates, the postcode or the area name. Postcode lookups run in a signed-in, rate-limited Next.js route (30 an hour) against local GeoNames tables, so no third-party geocoding service ever sees what users type. The optional "rough area" text ("Near Elm Park") and pickup details work as before. The public page and public query return tool name and category only.

**Data we send.** n8n gets ids, first names, tool names, dates and statuses, and nothing else. The AI helper gets the tool name only. Error reports carry no item data. n8n doesn't save successful runs and deletes the rest after 7 days.

**Access control.** Enforced in every Convex function from the verified identity (see [Roles](#architecture)). The Next.js proxy keeps signed-out visitors off app pages, but that is only for UX: the real checks are in Convex. Admin actions are logged as structured lines (who, what, which id), without personal details.

**Input handling.** Server-side length limits and trimming on every text field, dates validated as real calendar dates, numbers range-checked. React escapes output, and there is no `dangerouslySetInnerHTML`. Errors shown to users are friendly messages, and internal errors are redacted (`REDACT_LOGS_TO_CLIENT`).

**AI helper (optional).** Off unless configured. Signed-in users only, 10 suggestions per hour each, 1 KB request limit and a 10-second timeout. The model's answer is validated with zod and clamped to our own categories before the user sees it, and the user reviews it before saving. Logs record the error type, never the input or output.

**Web hardening.** `X-Frame-Options: DENY`, `nosniff`, a strict referrer policy, a restrictive `Permissions-Policy` (geolocation only for our own pages, for "Use my location"), HSTS, and no `X-Powered-By`. A full Content-Security-Policy is listed in [PRODUCTION.md](PRODUCTION.md) because Clerk needs per-deployment hosts.

**Supply chain and CI.** Actions pinned to commit SHAs, `permissions: {}` by default, no secrets in CI (so fork pull requests are safe), `npm ci --ignore-scripts`, `npm audit` on production dependencies, CodeQL, and Dependabot for npm, Actions and Docker images. A vulnerable `ws` version inside Convex's client is overridden to the patched release.

**Photos.** Stock photos are licensed (see Credits), resized to WebP, and stripped of EXIF and GPS data.

---

## Tests and CI

```bash
npm test          # 49 unit tests: Convex rules + RBAC (convex-test), distances and the far rule, postcode lookup, HMAC, and the n8n Code nodes
npm run e2e       # Playwright: public page, signed-in pages blocked for visitors, headers, axe (WCAG 2.1 AA)
npm run typecheck && npm run lint && npm run n8n:check
```

**On every pull request** (see [docs/SHIPPING.md](docs/SHIPPING.md) for the full process, staging and rollback):

- **CI**: everything above, plus a repository check that fails if keys, `.env` files, backups or huge files are committed.
- **Claude review**: an AI code review posted as PR comments (security, privacy, loan rules, missing tests). A person still decides. Never runs for pull requests from forks, so the API key can't be misused.
- **Vercel preview + Staging journeys**: each PR gets a staging copy, and Playwright signs in as two test neighbors (Clerk testing tokens, Development instance only) and clicks through every feature end to end: list a tool, find it by distance, request, approve, see the pickup note only after approval, hand over, return on time, cancel, decline, the far-away rules, and admin access. Screenshots and traces are kept when a step fails.
- **Rollback**: squash merges (one commit per change, undone with GitHub's Revert), tagged releases, Vercel Instant Rollback, and `npm run backup:data` (Convex export to a dated ZIP, restored with `npx convex import --replace-all`).

The n8n tests run the **exact JavaScript from the exported workflow files** in a sandbox and check it against the Convex signing code: valid requests, wrong secret, tampered body, other path, stale timestamp, duplicate delivery, empty overdue list, and that error reports carry no data. The Convex tests cover ownership, admin-only functions, overlap and trust-ladder rules, idempotent write-backs and signature checks on the HTTP endpoints.

CI (`.github/workflows/ci.yml`) runs all of the above plus `next build` and an `npm audit` on every push and pull request.

---

## Moving to Convex Cloud

Self-hosting keeps everything on one machine for this exercise. To move to Convex's hosted service:

1. Create a project at [dashboard.convex.dev](https://dashboard.convex.dev) and run `npx convex dev` once (remove the two `CONVEX_SELF_HOSTED_*` lines from `.env.local` first). It writes `CONVEX_DEPLOYMENT` and prints your `https://<name>.convex.cloud` URL.
2. Set `NEXT_PUBLIC_CONVEX_URL` to that URL.
3. Set the Convex env vars on the new deployment: `CLERK_JWT_ISSUER_DOMAIN`, `CONVEX_TO_N8N_SECRET`, `N8N_TO_CONVEX_SECRET`, and `N8N_WEBHOOK_URL`. Your n8n must now be reachable from the internet over HTTPS, either n8n Cloud or self-hosted behind TLS.
4. In n8n, set `CONVEX_SITE_URL` to `https://<name>.convex.site` (HTTP actions use the `.site` domain).
5. Remove the `backend` and `dashboard` services from `docker-compose.yml`.

Nothing in the code changes: the signed paths are the same.

---

## Credits

- Photos: licensed stock from Freepik (via Magnific). They are licensed for this project only and must not be reused elsewhere.
- Postal-area data: [GeoNames](https://www.geonames.org/) postal code files, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). UK data contains Royal Mail data © Royal Mail copyright and database right. Built into `data/geo/*.tsv` (one rounded centre per ZIP, UK district or Canadian FSA) by `scripts/build-geo.py`.
- Fonts: Atkinson Hyperlegible (Braille Institute) and Lexend Deca, both under the SIL Open Font License, served by `next/font`.
