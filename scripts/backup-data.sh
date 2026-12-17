#!/usr/bin/env bash
# Saves all LendLoop data (users, tools, loans, reports, automation records) to a dated ZIP in backups/.
#   bash scripts/backup-data.sh            local Convex (Docker)
#   bash scripts/backup-data.sh staging    staging Convex (needs .env.staging from staging-setup.sh)
# Restore (replaces ALL data in that deployment; make a fresh backup first):
#   npx convex import --replace-all backups/<file>.zip                       (local)
#   CONVEX_DEPLOY_KEY=<staging key> npx convex import --replace-all backups/<file>.zip   (staging)
# Backups contain first names and loan history: they stay on your computer (backups/ is git-ignored).
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p backups && chmod 700 backups
target=${1:-local}
file="backups/lendloop-${target}-$(date +%Y%m%d-%H%M%S).zip"
if [[ "$target" == "staging" ]]; then
  key=$(grep -E '^CONVEX_DEPLOY_KEY=' .env.staging 2>/dev/null | cut -d= -f2- || true)
  [[ -n "$key" ]] || { echo "Run scripts/staging-setup.sh first." >&2; exit 1; }
  CONVEX_DEPLOY_KEY="$key" npx convex export --path "$file"
else
  npx convex export --path "$file"
fi
chmod 600 "$file"
echo "Saved $file"
