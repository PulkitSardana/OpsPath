#!/bin/sh
# Local CI: the same checks a hosted pipeline would run, on your machine.
# Copy to scripts/verify-local.sh and run before every push and deploy.
set -eu
cd "$(dirname "$0")/.."

step() { printf '\n== %s\n' "$1"; }

step "1. Clean install"
npm ci

step "2. Lint and type-check"
npm run lint --if-present
npm run typecheck --if-present

step "3. Tests"
npm test --if-present

step "4. Build"
npm run build --if-present

step "5. Secret scan (staged and tracked files)"
if git grep -nIE '(api[_-]?key|secret|token|password)\s*[:=]\s*["'"'"'][A-Za-z0-9_\-]{16,}' -- ':!*.example' ':!*.md' >/dev/null; then
  echo "Possible secret found. Move it to your platform's secret store."; exit 1
fi

step "6. Deploy dry run"
npx wrangler deploy --dry-run --outdir .wrangler/dry-run

printf '\nAll checks passed. Deploy with: npx wrangler deploy\n'
