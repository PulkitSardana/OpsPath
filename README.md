# OpsPath

### ▶️ Live: **[opspath.sjapathway.com](https://opspath.sjapathway.com)**

**Deployment, migration, local CI and monitoring templates for modern serverless stacks, with working tools you can try in the browser.**

OpsPath is an open-source project by [SJA Pathway](https://sjapathway.com) for the **DevOps / cloud** track. It is built in the open by the community: pick a task, ship real infrastructure tooling, and build portfolio work that teams can drop into production.

![OpsPath hero: a dotted globe of edge regions with deploy arcs and a heartbeat line](site/public/og.jpg)

## The problem it solves

Small teams on Cloudflare and Supabase keep relearning the same lessons the hard way: a cron that fires at the wrong hour because it runs in UTC, a wrangler config copied from an old project, a migration that locks a table or leaves a new table readable by anyone through the API, and no clear idea how much downtime they can afford. OpsPath packages those lessons as small, tested tools and templates.

- **Templates you can copy.** Wrangler configs, a local verify script, git hooks, an idempotent Supabase migration and a cron heartbeat Worker live in `templates/`.
- **Local CI, on purpose.** Every check runs on your machine through `scripts/verify-local.sh` before you push or deploy. OpsPath contains no hosted workflow files.
- **One library, tested.** The logic lives in `lib/` as plain ES modules with `node --test` coverage, and the live site imports the same files.

## The tools

| Tool | What it does | Code |
|---|---|---|
| **Cron explainer** | Parses five-field cron (lists, ranges, steps, names, `@daily` macros), describes it in plain English, lists the next five runs in UTC and your local time, and warns about day 31, every-minute jobs and day-of-week ambiguity. | `lib/cron.js` |
| **Deploy config generator** | Builds a commented `wrangler.jsonc` for static assets, Workers or both, with custom domains, KV, D1 and R2 bindings, cron triggers and observability. Also generates a matching local verify script and a deploy checklist. | `lib/wrangler.js` |
| **Migration linter** | Lints Supabase / Postgres migrations for idempotency, destructive changes, NOT NULL columns without defaults, table rewrites, policies that fail on re-run, `SECURITY DEFINER` without `search_path` and new public tables without row level security. Line numbers and fixes for every finding. | `lib/migration.js` |
| **Uptime & SLO** | Error budget, burn rate and "the nines" table for any availability target, plus a 15-point production-readiness checklist saved in your browser and exportable as Markdown. | `lib/slo.js` |

All sample data in the demo is fictional.

## Run it locally

Works from a clean clone with Node 20 or newer.

```bash
git clone https://github.com/SJA-Pathway/OpsPath.git
cd OpsPath
npm test                 # library tests
npm run verify           # tests + task/issue checks + template checks + site build
cd site && npm install
npm run dev              # builds site/dist and serves it at http://localhost:8787
```

The site needs no environment variables. `.env.example` lists `CLOUDFLARE_ACCOUNT_ID`, which maintainers set in their shell when deploying; never commit values.

## Project layout

```
lib/                     the library (ES modules, no dependencies)
  cron.js                parse, describe, next runs, lint
  wrangler.js            wrangler.jsonc + verify script + deploy checklist
  migration.js           SQL migration linter
  slo.js                 error budgets, nines, readiness checklist
test/                    node --test suites for every module
templates/
  cloudflare/            wrangler templates
  local-ci/              verify-local.sh and a pre-push hook
  supabase/              idempotent migration template (lints clean)
  monitoring/            cron heartbeat Worker
scripts/
  verify-local.sh        the local verify pipeline
  make-issues.mjs        builds issues.json from tasks.json
  check-tasks.mjs        validates tasks.json and issues.json
site/
  public/                the static site (HTML, CSS, JS, images)
  scripts/build.mjs      copies public/, lib/ and tasks.json into dist/
  wrangler.jsonc         Cloudflare static-assets Worker "opspath"
tasks.json               the task board: 100 tasks
issues.json              the same tasks as GitHub issue payloads
```

## How the site and task board work

`site/scripts/build.mjs` copies `site/public/`, the repo's `lib/` and `tasks.json` into `site/dist/`, which Cloudflare serves as static assets at opspath.sjapathway.com. The demo imports `lib/` directly, so a library fix reaches the site at the next deploy.

The task board renders `tasks.json`: filter by track (AI, web, content, design), feature, level and status. "Claim on GitHub" opens a pre-filled issue; "Taken?" searches for an existing one. When your PR ships a task, set its `status` to `"done"` in the same PR, and run `npm run issues` if you changed any task text.

Deploy (maintainers): `npm run verify`, then `cd site && npm run deploy`.

## Design notes

OpsPath shares the SJA Pathway open-source family look with Cairn (WebPath), AIPath, Lifeloop (AppPath) and PlayPath: warm paper neutrals, SJA Pathway gold as the single accent, Fraunces for display, Instrument Sans for text and JetBrains Mono for code. Dark mode is a re-picked night palette that follows your system setting, with a toggle that remembers your choice. The hero is an edge-network globe: a deploy leaves the origin and arcs out to each region in turn while a heartbeat line pulses underneath. Scroll reveals, skeleton loading states and every animation respect `prefers-reduced-motion`. The layout is phone first, with 44 px tap targets and visible focus states.

## Who can contribute

Contributing is completely free and open to everyone. This track is aimed at people with 2–3 years of DevOps / cloud experience. If you have strong projects, 1 year works too.

House rule: no hosted CI workflow files. Checks belong in `scripts/verify-local.sh` (the verify script fails if a workflows folder appears), and deploys go through wrangler.

1. Pick an open task on the [task board](https://opspath.sjapathway.com/#tasks). Good first issues are a gentle start.
2. Claim it on GitHub so nobody duplicates your work.
3. Fork, branch as `feat/<task-id>-short-name`, and open a PR with tests.
4. Mark the task done in `tasks.json` in the same PR.
5. Tag the maintainer on the PR and say hello on Discord.

## Monthly challenge

Make 50 meaningful commits this month and you'll get a certificate of appreciation, plus a feature on SJA Pathway's LinkedIn and website. Meaningful means real work: features, fixes, tests and docs. This is separate from the internship certificate and reference letter that come with the paid [internship plans](https://sjapathway.com/#pricing).

## Community

| | |
|---|---|
| Discord | [discord.gg/N2hvaYvQDS](https://discord.gg/N2hvaYvQDS) (100+ members) |
| WhatsApp channel | [SJA Pathway channel](https://whatsapp.com/channel/0029Vb6wksoL7UVaeAyIRA1N) (1,000+ followers) |
| GitHub | [github.com/SJA-Pathway/OpsPath](https://github.com/SJA-Pathway/OpsPath) |
| Website | [sjapathway.com](https://sjapathway.com) |
| Contact | info@sjapathway.com |

## Deployment

The live site at [opspath.sjapathway.com](https://opspath.sjapathway.com) is served by one shared Cloudflare Worker that hosts every SJA Pathway Path site. Its source is in [`SJA-Pathway/AIPath` → `hub/`](https://github.com/SJA-Pathway/AIPath/tree/main/hub). `npm run deploy` in `site/` builds `site/dist` locally; maintainers then deploy from the hub (`cd hub && node build.mjs && npx wrangler deploy`), which picks up this repo's `site/` build.

## Licence

MIT. See [LICENSE](LICENSE).
