// Uptime and SLO helpers: error budgets, burn rate and a production-readiness
// checklist for small serverless services.

/** Human duration from minutes, e.g. 43.8 -> "43 min 48 s". */
export function formatMinutes(min) {
  if (min < 1) return `${Math.round(min * 60)} s`;
  if (min < 60) { const s = Math.round((min % 1) * 60); return `${Math.floor(min)} min${s ? ` ${s} s` : ""}`; }
  const h = Math.floor(min / 60), m = Math.round(min % 60);
  if (h < 48) return `${h} h${m ? ` ${m} min` : ""}`;
  return `${(min / 1440).toFixed(1)} days`;
}

/**
 * Error budget for an availability target.
 * @param {number} targetPct e.g. 99.9
 * @param {number} windowDays e.g. 30
 * @param {number} downMinutes downtime already spent in this window
 * @param {number} elapsedDays how far into the window we are
 */
export function errorBudget(targetPct, windowDays = 30, downMinutes = 0, elapsedDays = windowDays) {
  if (!(targetPct > 0 && targetPct < 100)) throw new Error("Target must be between 0 and 100, e.g. 99.9.");
  if (!(windowDays > 0)) throw new Error("Window must be at least one day.");
  const total = windowDays * 1440;
  const budget = total * (1 - targetPct / 100);
  const remaining = budget - downMinutes;
  const elapsed = Math.min(Math.max(elapsedDays, 0.0001), windowDays);
  const burnRate = budget ? downMinutes / (budget * (elapsed / windowDays)) : 0;
  return {
    budgetMinutes: budget,
    remainingMinutes: remaining,
    usedPct: budget ? Math.min(999, (100 * downMinutes) / budget) : 0,
    achievedPct: 100 * (1 - downMinutes / (elapsed * 1440)),
    burnRate,
    perDay: (budget / windowDays),
    perWeek: (budget / windowDays) * 7,
    status: remaining < 0 ? "exhausted" : burnRate > 2 ? "burning" : burnRate > 1 ? "watch" : "healthy",
  };
}

/** Downtime allowed per period for the classic "nines". */
export const NINES = [99, 99.5, 99.9, 99.95, 99.99].map((t) => ({ target: t, perMonth: 43200 * (1 - t / 100), perYear: 525600 * (1 - t / 100) }));

export const READINESS = [
  { group: "Monitoring", items: [
    ["uptime", "External uptime check every minute from more than one region"],
    ["errors", "Error rate tracked, with an alert on a sustained spike"],
    ["cron", "Every scheduled job reports a heartbeat, and missing beats alert"],
    ["logs", "Structured logs with request ids, retained at least 7 days"],
  ] },
  { group: "Deploys", items: [
    ["verify", "Local verify script (tests, build, dry-run) passes before every deploy"],
    ["rollback", "Rollback is one command and has been tested"],
    ["secrets", "Secrets live in the platform secret store, never in the repo"],
    ["migrations", "Database migrations are idempotent and reviewed separately from code"],
  ] },
  { group: "Resilience", items: [
    ["backups", "Automated database backups, with a restore drill in the last 90 days"],
    ["timeouts", "Every outbound call has a timeout and a retry limit"],
    ["limits", "Rate limits on public endpoints"],
    ["status", "A status page or channel users can check during incidents"],
  ] },
  { group: "People", items: [
    ["oncall", "Someone is clearly on call, with a phone alert route"],
    ["runbook", "Runbooks for the top three failure modes"],
    ["postmortem", "Blameless post-incident reviews with tracked actions"],
  ] },
];

/** Scores a checklist state object { id: true } -> { done, total, pct, missing }. */
export function readinessScore(state) {
  const all = READINESS.flatMap((g) => g.items);
  const done = all.filter(([id]) => state[id]).length;
  return { done, total: all.length, pct: Math.round((100 * done) / all.length), missing: all.filter(([id]) => !state[id]).map(([, t]) => t) };
}
