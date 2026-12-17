#!/usr/bin/env bash
# LendLoop staging, one-time setup (safe to run again). See docs/SHIPPING.md first.
# Connects the staging Convex (Convex Cloud) to a staging n8n on your computer, through a tunnel.
# Needs: Docker, Node.js 22.12+, openssl, and scripts/setup.sh run once before (for npm packages).
set -euo pipefail
cd "$(dirname "$0")/.."

say()  { printf '\n\033[1;32m==> %s\033[0m\n' "$*"; }
fail() { printf '\n\033[1;31mStopped: %s\033[0m\n' "$*" >&2; exit 1; }
rand() { openssl rand -hex 32; }
set_var() {
  local file=$1 name=$2 value=$3
  touch "$file"; chmod 600 "$file"
  if grep -q "^${name}=" "$file"; then
    local tmp; tmp=$(mktemp)
    awk -v n="$name" -v v="$value" 'BEGIN{FS=OFS="="} $1==n{print n"="v; next} {print}' "$file" >"$tmp" && mv "$tmp" "$file"
  else
    printf '%s=%s\n' "$name" "$value" >>"$file"
  fi
}
get_var() { grep -E "^$2=" "$1" 2>/dev/null | head -1 | cut -d= -f2- || true; }

command -v docker >/dev/null || fail "Docker isn't installed or isn't running."
[[ -d node_modules ]] || fail "Run scripts/setup.sh first (it installs the app packages)."

say "1/5 Staging settings (.env.staging, private to you)"
touch .env.staging; chmod 600 .env.staging
if [[ -z "$(get_var .env.staging CONVEX_DEPLOY_KEY)" ]]; then
  echo "Use the deploy key made for this script (Convex > staging project > Production > Settings > Deploy Keys)."
  read -r -s -p "Staging deploy key (typing is hidden): " v; echo
  [[ -n "$v" ]] || fail "Nothing was pasted. Run this again and paste the deploy key."
  [[ "$v" != dev:* && "$v" != preview:* ]] || fail "That's a development or preview key. Use a key from the staging project's Production deployment."
  set_var .env.staging CONVEX_DEPLOY_KEY "$v"
fi
if [[ -z "$(get_var .env.staging STAGING_CONVEX_SITE_URL)" ]]; then
  echo "Convex dashboard > staging project > Settings > URL & Deploy Key > HTTP Actions URL (ends in .convex.site)."
  read -r -p "HTTP Actions URL: " v
  [[ "$v" == https://*.convex.site* ]] || fail "That should look like https://something-123.convex.site"
  set_var .env.staging STAGING_CONVEX_SITE_URL "${v%/}"
fi
if [[ -z "$(get_var .env.staging CLERK_JWT_ISSUER_DOMAIN)" ]]; then
  v=$(get_var .env CLERK_JWT_ISSUER_DOMAIN)
  [[ -n "$v" && "$v" != *your-app* ]] || read -r -p "Clerk Frontend API URL (https://xxxx.clerk.accounts.dev): " v
  set_var .env.staging CLERK_JWT_ISSUER_DOMAIN "${v%/}"
fi
for v in CONVEX_TO_N8N_SECRET N8N_TO_CONVEX_SECRET; do
  [[ -n "$(get_var .env.staging $v)" ]] || set_var .env.staging "$v" "$(rand)"
done
mkdir -p secrets-staging && chmod 700 secrets-staging
[[ -s secrets-staging/n8n_encryption_key ]] || rand >secrets-staging/n8n_encryption_key
if [[ ! -s secrets-staging/n8n_runners_token ]]; then
  token=$(rand); printf '%s' "$token" >secrets-staging/n8n_runners_token
  printf 'N8N_RUNNERS_AUTH_TOKEN=%s\n' "$token" >secrets-staging/runners.env
fi
chmod 600 secrets-staging/*

key=$(get_var .env.staging CONVEX_DEPLOY_KEY)
staging() { CONVEX_DEPLOY_KEY="$key" npx convex "$@"; }

say "2/5 Settings on the staging Convex (values are never printed)"
for v in CLERK_JWT_ISSUER_DOMAIN CONVEX_TO_N8N_SECRET N8N_TO_CONVEX_SECRET; do
  staging env set "$v" "$(get_var .env.staging $v)" >/dev/null
done

say "3/5 Deploying the Convex functions to staging and adding the demo neighbors"
staging deploy
staging run seed:run >/dev/null

say "4/5 Starting staging n8n, the webhook gate and the tunnel"
compose() { docker compose --env-file .env.staging -f docker-compose.staging.yml "$@"; }
compose up -d
for _ in $(seq 1 45); do curl -sf http://127.0.0.1:5680/healthz >/dev/null 2>&1 && break; sleep 2; done
compose exec -T n8n n8n import:workflow --separate --input=/workflows
for id in lendloopErrors01 lendloopRequest1 lendloopOverdue1; do
  compose exec -T n8n n8n publish:workflow --id="$id"
done
compose restart n8n >/dev/null

say "5/5 Connecting the tunnel"
bash scripts/staging-tunnel.sh

cat <<MSG

  Staging automations are running on this computer.
  Staging n8n editor:  http://localhost:5680  (create its login the first time)
  After a restart:     docker compose --env-file .env.staging -f docker-compose.staging.yml up -d
                       then: bash scripts/staging-tunnel.sh
  Stop it:             docker compose --env-file .env.staging -f docker-compose.staging.yml down
MSG
