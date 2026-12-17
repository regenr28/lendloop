# Running LendLoop in production

What I would change before real neighbors use it, most important first.

## 1. Hosting and secrets

- **Convex Cloud** instead of self-hosting (see the README). It gives backups, point-in-time restore and TLS with no extra work. If it has to stay self-hosted: Postgres storage, TLS in front, image digests pinned, and the dashboard behind SSO or not exposed at all.
- **Next.js** on Vercel or AWS (Amplify, or containers on ECS Fargate behind CloudFront and WAF), with separate preview and production environments, each with its own Clerk instance, Convex deployment and secrets.
- **n8n** behind HTTPS with SSO, `N8N_SECURE_COOKIE=true`, Postgres instead of SQLite, queue mode with Redis if volume grows, images pinned by digest, and the editor reachable only over a VPN or an IP allowlist. Only the webhook path is public.
- **Secrets** in AWS Secrets Manager (or Vercel/Convex encrypted env), not `.env` files. The two HMAC secrets would be rotated on a schedule. The scheme already carries a version (`v1`), so a rotation can accept both the old and new secret for a short overlap.

## 2. Security hardening

- **Content-Security-Policy** with nonces (Next.js proxy), allowing only the app, Clerk's Frontend API and the Convex URL. Report violations to a collector before enforcing.
- **Rate limits** on Convex mutations (requests per user per hour, listings per day), using the Convex rate-limiter component. The AI helper's in-memory limit becomes a shared store (Redis or the same component), because several app servers don't share memory.
- **n8n Code-node env access.** Today Code nodes read the two signing secrets through `$env`, which means `N8N_BLOCK_ENV_ACCESS_IN_NODE=false`. In production I'd move signing into a small custom n8n node (or n8n's external secrets) so env access can stay blocked.
- **Abuse handling:** report and block users, hide listings pending review, and email verification required by Clerk.
- **Bot protection** on sign-up (Clerk's built-in) and WAF rules on the public page.
- **Audit log table** in Convex for admin actions (today they are structured log lines), kept for a fixed period.
- **Dependency and image scanning** in CI (Trivy for the Docker images), plus branch protection that requires CI and a review before merging to main.

## 3. Reliability

- **Monitoring:** Sentry for the browser and Next.js (errors, with PII scrubbing on), Datadog or Axiom for Convex log streams, and n8n metrics (`N8N_METRICS=true`) scraped into the same dashboards.
- **Alerts:** a delivery marked failed, an n8n error report, or the daily reminder run not finishing by 9:30 (a dead-man's switch such as a Healthchecks.io ping at the end of the workflow). Today these are visible on the Admin page; production needs them to page someone.
- **Real notification channels** (email via Resend or SES, optional SMS) with per-user preferences and unsubscribe links. The recipient's address would be looked up from Clerk at send time by n8n, not stored in Convex, keeping data minimal.
- **Time zones:** store each user's time zone and send reminders at 9:00 local time, not one server time zone.
- **Load and soak tests** on the overdue endpoint, and pagination once there are more than a few hundred overdue loans (the endpoint returns at most 500 per run today).

## 4. Privacy and compliance

- A privacy notice and terms, a data-processing record listing Clerk, Convex, n8n, AWS and the email provider, and DPAs with each.
- **Data subject requests:** an account-deletion flow that removes the Convex user row and anonymizes their loans (keeping counts the community relies on), triggered by Clerk's `user.deleted` webhook (signed with Svix).
- **Retention:** delete delivery bodies after 30 days, reminders and n8n errors after 90 days, with a Convex cron.
- **Region:** pick the Convex, Clerk and AWS regions to match where users live (e.g. EU for UK and EU users).

## 5. Product

- Lender and borrower messaging inside the app, so nobody needs to share a phone number.
- Photos on listings (Convex file storage), with EXIF stripped on upload and moderation.
- Ratings after each loan, feeding the trust ladder.
- Accessibility review with screen-reader users, beyond the automated axe checks.
