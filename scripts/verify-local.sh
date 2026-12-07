#!/bin/sh
# Local verification: run before every push. OpsPath has no hosted CI by design;
# this script is the pipeline.
set -e
cd "$(dirname "$0")/.."
echo "1/5 library tests"
node --test test/*.test.js
echo "2/5 task board and issues"
node scripts/check-tasks.mjs
echo "3/5 templates"
sh -n templates/local-ci/verify-local.sh && echo "  ok verify-local.sh syntax"
node -e "JSON.parse(require('fs').readFileSync('templates/cloudflare/static-assets.wrangler.jsonc','utf8').replace(/^\s*\/\/.*$/gm,''))" && echo "  ok wrangler template parses"
node --input-type=module -e "import { lintMigration } from './lib/migration.js'; import { readFileSync } from 'node:fs'; const r = lintMigration(readFileSync('templates/supabase/migration-template.sql','utf8')); if (r.score < 100) { console.error(r.findings); process.exit(1) } console.log('  ok migration template lints clean')"
echo "4/5 no hosted workflow files"
if [ -d .github/workflows ]; then echo "  .github/workflows must not exist in OpsPath"; exit 1; fi
echo "  ok"
echo "5/5 site build"
node site/scripts/build.mjs
echo "All checks passed."
