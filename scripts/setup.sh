#!/usr/bin/env bash
# LendLoop one-time setup. Safe to run again: it keeps what already exists.
# Needs: Docker (with compose), Node.js 22.12+ (24 LTS recommended), openssl, and a free Clerk account.
set -euo pipefail
cd "$(dirname "$0")/.."

say()  { printf '\n\033[1;32m==> %s\033[0m\n' "$*"; }
fail() { printf '\n\033[1;31mStopped: %s\033[0m\n' "$*" >&2; exit 1; }
rand() { openssl rand -hex 32; }

command -v docker >/dev/null || fail "Docker isn't installed. Get Docker Desktop from docker.com, start it, then run this again."
docker compose version >/dev/null 2>&1 || fail "Docker Compose isn't available. Update Docker Desktop, then run this again."
command -v node >/dev/null || fail "Node.js isn't installed. Get the LTS version from nodejs.org, then run this again."
node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>=24||(a===22&&b>=12)?0:1)' \
  || fail "Node.js $(node -v) is too old. Install the LTS version (24) from nodejs.org, then run this again."
command -v openssl >/dev/null || fail "openssl isn't installed."

# set_var FILE NAME VALUE: replace or append NAME=VALUE without printing the value.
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
is_placeholder() { [[ -z "$1" || "$1" == *"..."* || "$1" == "generated-by-setup" || "$1" == *"your-app"* ]]; }

say "1/7 Creating your private settings (.env)"
[[ -f .env ]] || cp .env.example .env
chmod 600 .env
for v in CONVEX_INSTANCE_SECRET CONVEX_TO_N8N_SECRET N8N_TO_CONVEX_SECRET; do
  is_placeholder "$(get_var .env $v)" && set_var .env "$v" "$(rand)"
done
mkdir -p secrets && chmod 700 secrets
[[ -s secrets/n8n_encryption_key ]] || rand >secrets/n8n_encryption_key
if [[ ! -s secrets/n8n_runners_token ]]; then
  token=$(rand); printf '%s' "$token" >secrets/n8n_runners_token
  printf 'N8N_RUNNERS_AUTH_TOKEN=%s\n' "$token" >secrets/runners.env
fi
chmod 600 secrets/*

say "2/7 Your Clerk keys (Clerk dashboard > API keys). Typing is hidden for the secret key."
if is_placeholder "$(get_var .env NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY)"; then
  read -r -p "Publishable key (starts with pk_): " v; set_var .env NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY "$v"
fi
if is_placeholder "$(get_var .env CLERK_SECRET_KEY)"; then
  read -r -s -p "Secret key (starts with sk_): " v; echo; set_var .env CLERK_SECRET_KEY "$v"
fi
if is_placeholder "$(get_var .env CLERK_JWT_ISSUER_DOMAIN)"; then
  read -r -p "Frontend API URL (like https://xxxx.clerk.accounts.dev): " v; set_var .env CLERK_JWT_ISSUER_DOMAIN "${v%/}"
fi

say "3/7 Installing app packages"
npm ci --no-audit --no-fund

say "4/7 Starting Convex and n8n in Docker (first time downloads take a few minutes)"
docker compose up -d --wait backend
docker compose up -d

say "5/7 Connecting the Convex command line to your local Convex"
if is_placeholder "$(get_var .env.local CONVEX_SELF_HOSTED_ADMIN_KEY)"; then
  key=$(docker compose exec -T backend ./generate_admin_key.sh | tail -1 | tr -d '\r')
  [[ -n "$key" ]] || fail "Couldn't create the Convex admin key."
  set_var .env.local CONVEX_SELF_HOSTED_URL http://127.0.0.1:3210
  set_var .env.local CONVEX_SELF_HOSTED_ADMIN_KEY "$key"
  set_var .env CONVEX_SELF_HOSTED_ADMIN_KEY "$key"
fi
# Server-side settings live in Convex itself, not in the browser bundle.
for v in CLERK_JWT_ISSUER_DOMAIN CONVEX_TO_N8N_SECRET N8N_TO_CONVEX_SECRET; do
  npx convex env set "$v" "$(get_var .env $v)" >/dev/null
done
npx convex env set N8N_WEBHOOK_URL http://n8n:5678/webhook/lendloop-loan-events >/dev/null
npx convex dev --once
npx convex run seed:run >/dev/null

say "6/7 Loading the n8n workflows"
for _ in $(seq 1 45); do curl -sf http://127.0.0.1:5678/healthz >/dev/null 2>&1 && break; sleep 2; done
docker compose exec -T n8n n8n import:workflow --separate --input=/workflows
for id in lendloopErrors01 lendloopRequest1 lendloopOverdue1; do
  docker compose exec -T n8n n8n publish:workflow --id="$id"
done
docker compose restart n8n >/dev/null

say "7/7 Done"
cat <<MSG
  Start the app:      npm run dev            then open http://localhost:3000
  n8n:                http://localhost:5678  (create your n8n login the first time)
  Convex dashboard:   http://localhost:6791  (admin key is in .env.local)

  Make yourself an admin: sign in to the app once, then run
      npx convex run admin:promoteNewestMember
MSG
