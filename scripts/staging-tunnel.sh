#!/usr/bin/env bash
# Gives the staging Convex the current tunnel address of your staging n8n.
# Run it whenever the staging stack (re)starts: a quick tunnel gets a new address each time.
set -euo pipefail
cd "$(dirname "$0")/.."

say()  { printf '\n\033[1;32m==> %s\033[0m\n' "$*"; }
fail() { printf '\n\033[1;31mStopped: %s\033[0m\n' "$*" >&2; exit 1; }
get_var() { grep -E "^$2=" "$1" 2>/dev/null | head -1 | cut -d= -f2- || true; }

[[ -f .env.staging ]] || fail "Run scripts/staging-setup.sh first."
key=$(get_var .env.staging CONVEX_DEPLOY_KEY)
compose() { docker compose --env-file .env.staging -f docker-compose.staging.yml "$@"; }

say "Waiting for the tunnel address"
url=""
for _ in $(seq 1 30); do
  url=$(compose logs tunnel 2>/dev/null | grep -Eo 'https://[a-z0-9-]+\.trycloudflare\.com' | tail -1 || true)
  [[ -n "$url" ]] && break
  sleep 2
done
[[ -n "$url" ]] || fail "No tunnel address yet. Check with: docker compose -f docker-compose.staging.yml logs tunnel"

# The deploy key picks the staging deployment, ahead of any local settings in .env.local.
CONVEX_DEPLOY_KEY="$key" npx convex env set N8N_WEBHOOK_URL "$url/webhook/lendloop-loan-events" >/dev/null
say "Staging Convex now sends loan events to $url (only the loan-events webhook is reachable there)"
