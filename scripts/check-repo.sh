#!/usr/bin/env bash
# Fails if a tracked file should never be in the repository: keys, local settings, backups, huge files.
set -euo pipefail
cd "$(dirname "$0")/.."
bad=0
while IFS= read -r f; do
  case "$f" in
    .env.example) ;;
    .env|.env.*|*/.env|*/.env.*|secrets/*|secrets-staging/*|backups/*|*.pem|*.key|*.p12|id_rsa*|*.zip)
      echo "Not allowed in the repo: $f"; bad=1 ;;
  esac
  if [[ -f "$f" ]] && (( $(wc -c <"$f") > 3000000 )); then echo "Too large (over 3 MB): $f"; bad=1; fi
done < <(git ls-files)
if git grep -nIE '(sk_(live|test)_[A-Za-z0-9]{20,}|sk-ant-[A-Za-z0-9_-]{20,}|prod:[a-z0-9-]+\|[A-Za-z0-9=]{20,}|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----)' -- . ':!scripts/check-repo.sh'; then
  echo "A real-looking key is in the files above."; bad=1
fi
(( bad == 0 )) && echo "Repository check passed: no keys, local settings, backups or huge files."
exit $bad
