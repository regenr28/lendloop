# How changes ship

Every change goes the same way:

**branch → pull request → automatic checks + AI review + staging preview → you check → squash-merge → tag → (roll back if needed)**

Nothing reaches `main` without passing every check. GitHub keeps a public record of each step on the pull request.

| Check on every pull request | What it proves | Where |
|---|---|---|
| **Lint, types, tests, build** | Code style, TypeScript, 49 unit tests (loan rules, roles, privacy, HMAC, n8n code), production build, public-page and accessibility tests, no keys or private files in the repo | `.github/workflows/ci.yml` |
| **Claude review** | An AI code review posted as PR comments: security, privacy, loan rules, missing tests. A person still decides. | `.github/workflows/claude-review.yml` |
| **Vercel preview** | A live staging copy of the PR, with its own link | Vercel |
| **Staging journeys** | End-to-end tests on that preview: two real test accounts click through every feature from start to finish (list → request → approve → hand over → return, plus cancel, decline, far-away rules and admin access) | `.github/workflows/staging-journeys.yml`, `e2e/journeys/` |
| **CodeQL** | GitHub's security scan of the code | `.github/workflows/codeql.yml` |

---

## One-time setup

Do these once, in order. Never paste a key into a chat, an issue or a file in the repo: keys go only into the settings pages named below, or into the setup scripts (which hide what you type).

### 1. Put the code on GitHub (Terminal)

Install the GitHub command-line tool once (Mac, with [Homebrew](https://brew.sh)), then sign in:

```bash
brew install gh
```

```bash
gh auth login
```

Pick GitHub.com, HTTPS, and "Login with a web browser". Then, in the unzipped `lendloop` folder:

```bash
cd ~/Downloads/lendloop
```

```bash
git init -b main && git commit --allow-empty -m "Start LendLoop"
```

```bash
git remote add origin https://github.com/regenr28/lendloop.git && git push -u origin main
```

`main` now holds one empty starting commit, so the app itself can arrive as a pull request (a pull request needs something to compare against). Don't push the app yet: finish steps 2 to 6 first, so every check can run on it.

### 2. Repository settings (GitHub website)

- **Settings → General → Pull Requests:** allow **squash merging** only (untick merge commits and rebase merging), and tick **Automatically delete head branches**.
- **Settings → Secrets and variables → Actions → New repository secret**, one at a time:

| Secret | Where to get it |
|---|---|
| `ANTHROPIC_API_KEY` | [console.anthropic.com](https://console.anthropic.com) → API keys. Add a few dollars of credit; a review costs cents. |
| `CLERK_DEV_PUBLISHABLE_KEY` | Clerk → **Development** instance → API keys (`pk_test_…`) |
| `CLERK_DEV_SECRET_KEY` | Same page (`sk_test_…`) |
| `VERCEL_AUTOMATION_BYPASS_SECRET` | Step 4 below |

The Clerk keys must be the **Development** ones: Clerk refuses test sign-ins on production keys, and the test accounts (`…+clerk_test@example.com`) only exist there.

### 3. Staging Convex (Convex Cloud, free)

1. Sign up at [convex.dev](https://convex.dev) and create a project named **lendloop-staging**. It is only for staging and the demo site; your local Docker Convex stays separate.
2. Keep the deployment switcher on **Production** (this project's "production" is your staging), choose a region (US East), then **Settings → General → Deploy Keys → Create Deploy Key**. Make **two keys**, so each place gets only what it needs:
   - **`vercel-deploy`**: tick only `deployment:deploy`. For Vercel (step 4). It can upload code, not read or change data.
   - **`mac-staging-script`**: tick `deployment:deploy`, `deployment:env:view`, `deployment:env:write`, `deployment:functions:runInternalMutations`, `deployment:data:view`, `deployment:backups:create`, `deployment:backups:download`. For `staging-setup.sh` and backups (step 5); it stays in `.env.staging` on your computer.

   Convex shows each key once: keep them in a private note until steps 4 and 5 are done, then delete the note. If a command stops with *"You do not have permission to perform this operation (deployment:…)"*, make a new key with that permission added.
3. Note the **HTTP Actions URL** on the same settings page (ends in `.convex.site`) for step 5.

### 4. Vercel (free Hobby plan)

1. Sign up at [vercel.com](https://vercel.com) with GitHub, **Add New → Project**, import `regenr28/lendloop`.
2. Before deploying, add **Environment Variables** for **Production and Preview**:
   - `CONVEX_DEPLOY_KEY` = the **`vercel-deploy`** key from step 3
   - `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` = `pk_test_…`
   - `CLERK_SECRET_KEY` = `sk_test_…`
3. Deploy. `vercel.json` makes each build deploy the Convex functions to staging first, then build the site against it.
4. **Project Settings → Deployment Protection → Protection Bypass for Automation → Add**. Copy the secret into GitHub as `VERCEL_AUTOMATION_BYPASS_SECRET` (step 2). This lets the journey tests through Vercel's preview login, and nothing else.

Every pull request now gets its own preview link. `main` becomes the public demo site.

### 5. Staging automations (n8n on your computer + a tunnel)

Run the normal local setup once (`./scripts/setup.sh`, see README), then:

```bash
./scripts/staging-setup.sh
```

It asks for the **`mac-staging-script`** key (hidden) and the HTTP Actions URL. Then it:

1. Sets the staging Convex settings, without printing them.
2. Deploys the functions and adds the demo neighbors.
3. Starts a separate staging n8n with its own data and keys.
4. Opens a Cloudflare quick tunnel and tells staging Convex its address.

**Only one thing is public:** a small gate in front of n8n accepts just `POST /webhook/lendloop-loan-events`, and n8n still checks each request's signature. The n8n editor (<http://localhost:5680>) and everything else stay on your computer.

The quick tunnel's address changes whenever it restarts. After restarting your computer or Docker:

```bash
docker compose --env-file .env.staging -f docker-compose.staging.yml up -d
```

```bash
./scripts/staging-tunnel.sh
```

While your computer is off, staging still works, but loan notifications wait in the Admin → Automation tab (Retry sends them later). The overdue reminders run when n8n is next running.

### 6. Protect `main` (GitHub website)

**Settings → Rules → Rulesets → New branch ruleset**:

- **Name:** `main`. **Enforcement:** Active. **Target:** default branch.
- **Restrict deletions** and **Block force pushes**.
- **Require a pull request before merging.** Under allowed merge methods, keep **Squash** only. Tick **Require conversation resolution**, so every Claude review comment is answered or fixed.
- **Require status checks to pass**, and add: `Lint, types, tests, build`, `Claude review`, `Staging journeys`. A check appears in the list after it has run once, so come back after the first pull request.

---

## Every change

1. **Branch:**

   ```bash
   git checkout main && git pull && git checkout -b feature/short-name
   ```

2. **Commit and push:**

   ```bash
   git add -A && git commit -m "Title" -m "Description"
   ```

   ```bash
   git push -u origin HEAD
   ```

3. **Open the pull request:**

   ```bash
   gh pr create --fill --web
   ```

   The template asks what changed, how you checked it, and how to roll it back.

4. **Wait for the checks** on the PR page: CI, Claude review, the Vercel preview, then Staging journeys (they start when the preview is ready). A failed journey keeps screenshots and a step-by-step trace under the run's **Artifacts**.
5. **Read the Claude review.** Fix what it found (push again, and everything re-runs) or reply why not, then resolve each comment.
6. **Try it yourself** on the preview link. Tick the template's checklist.
7. **Back up the data** if the change touches the database (`convex/schema.ts` or a migration):

   ```bash
   ./scripts/backup-data.sh staging
   ```

8. **Squash and merge** on GitHub, with a clear title and description. This puts one commit on `main`, and one commit is easy to undo.
9. **Tag the release:**

   ```bash
   gh release create v1.0.0 --target main --generate-notes
   ```

   Then v1.1.0 for a new feature, v1.0.1 for a fix.

## Undo a change (rollback)

| What went wrong | Do this |
|---|---|
| A merged change broke the site | On the merged PR, click **Revert**. GitHub opens a pull request that undoes it; let the checks pass, then merge it. The revert also redeploys the previous Convex functions. |
| The site must be fixed right now | Vercel → Deployments → the last good Production deployment → **Instant Rollback** (seconds). Then do the Revert above, because Vercel's rollback doesn't change the Convex functions. |
| Data was damaged | Restore the backup from step 7. This replaces **all** data in staging: `CONVEX_DEPLOY_KEY=<key> npx convex import --replace-all backups/<file>.zip`, with a one-off key that also has `deployment:backups:import` and `deployment:data:write` (delete it afterwards) |
| Go back to a release | `git checkout -b restore-v1.0.0 v1.0.0`, then open a pull request from it. |
| An n8n workflow change broke automations | The workflows are files in `n8n/workflows/` (built from `n8n/src/`). Revert the PR, then re-import: `./scripts/staging-setup.sh` (safe to re-run). |

## Running the journeys yourself

They run on CI automatically. To run them from your computer against a preview link:

```bash
E2E_BASE_URL=https://<preview-link> CLERK_PUBLISHABLE_KEY=pk_test_… CLERK_SECRET_KEY=sk_test_… VERCEL_AUTOMATION_BYPASS_SECRET=… npm run e2e:journeys
```

Never point them at a production Clerk instance: they create two test accounts and test listings. They tidy up after themselves.

## Limits of this setup, on purpose

- Staging and the public demo share one Convex project (**lendloop-staging**), and each preview build deploys its functions there. That's fine for one developer. A team would use Convex preview deployments (one backend per pull request) and a separate production project: see [PRODUCTION.md](../PRODUCTION.md).
- The demo site uses Clerk's Development instance. Clerk shows a small "Development mode" badge and allows up to 100 users.
- The quick tunnel has no fixed address. A named Cloudflare tunnel on your own domain removes the need to run `staging-tunnel.sh`.
