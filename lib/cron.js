// Cron expression explainer. Parses standard five-field cron (the format used
// by Cloudflare Cron Triggers, Supabase pg_cron and most schedulers), describes
// it in plain English and lists upcoming run times in UTC.

const FIELDS = [
  { name: "minute", min: 0, max: 59 },
  { name: "hour", min: 0, max: 23 },
  { name: "day of month", min: 1, max: 31 },
  { name: "month", min: 1, max: 12, names: ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"] },
  { name: "day of week", min: 0, max: 6, names: ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"] },
];

export const MACROS = {
  "@yearly": "0 0 1 1 *", "@annually": "0 0 1 1 *", "@monthly": "0 0 1 * *",
  "@weekly": "0 0 * * 0", "@daily": "0 0 * * *", "@midnight": "0 0 * * *", "@hourly": "0 * * * *",
};

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function parseValue(v, f) {
  const up = v.toUpperCase();
  if (f.names && f.names.includes(up)) return f.names.indexOf(up) + f.min;
  if (!/^\d+$/.test(v)) throw new Error(`"${v}" is not a valid ${f.name}.`);
  let n = Number(v);
  if (f.name === "day of week" && n === 7) n = 0; // 7 is also Sunday
  if (n < f.min || n > f.max) throw new Error(`${f.name} must be between ${f.min} and ${f.max}; got ${v}.`);
  return n;
}

function parseField(text, f) {
  const out = new Set();
  for (const part of text.split(",")) {
    const [range, stepText] = part.split("/");
    const step = stepText === undefined ? 1 : Number(stepText);
    if (!Number.isInteger(step) || step < 1) throw new Error(`Step "/${stepText}" in the ${f.name} field must be a positive whole number.`);
    let lo, hi;
    if (range === "*") [lo, hi] = [f.min, f.max];
    else if (range.includes("-")) {
      const [a, b] = range.split("-");
      lo = parseValue(a, f); hi = parseValue(b, f);
      if (f.name === "day of week" && b === "7") hi = 6, out.add(0);
      if (lo > hi) throw new Error(`Range ${range} in the ${f.name} field runs backwards.`);
    } else {
      lo = parseValue(range, f);
      hi = stepText === undefined ? lo : f.max;
    }
    for (let i = lo; i <= hi; i += step) out.add(i);
  }
  return { values: [...out].sort((a, b) => a - b), any: text === "*", raw: text };
}

/** Parses an expression into its five fields. Throws an Error with a plain-language message. */
export function parseCron(expr) {
  const trimmed = expr.trim();
  const expanded = MACROS[trimmed.toLowerCase()] ?? trimmed;
  const parts = expanded.split(/\s+/).filter(Boolean);
  if (parts.length !== 5) throw new Error(`Cron needs 5 fields (minute hour day-of-month month day-of-week); this has ${parts.length}.`);
  const [minute, hour, dom, month, dow] = parts.map((p, i) => parseField(p, FIELDS[i]));
  return { minute, hour, dom, month, dow, expression: expanded };
}

const pad = (n) => String(n).padStart(2, "0");
const list = (items) => (items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`);
const isRange = (v) => v.length > 1 && v.every((x, i) => i === 0 || x === v[i - 1] + 1);
const stepOf = (f) => (f.raw.match(/^\*\/(\d+)$/) || [])[1];

/** Plain-English description, e.g. "Every 15 minutes, Monday to Friday (UTC)". */
export function describeCron(expr) {
  const c = parseCron(expr);
  let time;
  const mStep = stepOf(c.minute), hStep = stepOf(c.hour);
  if (c.minute.any && c.hour.any) time = "Every minute";
  else if (mStep && c.hour.any) time = `Every ${mStep} minutes`;
  else if (mStep && !c.hour.any && isRange(c.hour.values)) time = `Every ${mStep} minutes from ${pad(c.hour.values[0])}:00 to ${pad(c.hour.values.at(-1))}:${pad(c.minute.values.at(-1))}`;
  else if (!c.hour.any && c.minute.values.length === 1 && c.hour.values.length > 6 && isRange(c.hour.values)) time = `Hourly at minute ${c.minute.values[0]}, from ${pad(c.hour.values[0])}:00 to ${pad(c.hour.values.at(-1))}:00`;
  else if (c.hour.any && c.minute.values.length === 1) time = c.minute.values[0] === 0 ? "Every hour, on the hour" : `Every hour at ${c.minute.values[0]} minutes past`;
  else if (hStep && c.minute.values.length === 1) time = `Every ${hStep} hours at minute ${c.minute.values[0]}`;
  else if (c.minute.values.length * c.hour.values.length <= 6) time = `At ${list(c.hour.values.flatMap((h) => c.minute.values.map((m) => `${pad(h)}:${pad(m)}`)))}`;
  else time = `At minute ${c.minute.raw} past hour ${c.hour.raw}`;

  const bits = [time];
  if (!c.dom.any) bits.push(`on day ${list(c.dom.values.map(String))} of the month`);
  if (!c.dow.any) {
    const v = c.dow.values;
    const weekdays = v.join() === "1,2,3,4,5";
    bits.push(weekdays ? "Monday to Friday" : v.join() === "0,6" ? "on weekends" : `on ${list(v.map((d) => DAYS[d]))}`);
  }
  if (!c.dom.any && !c.dow.any) bits.push("(either day condition triggers a run)");
  if (!c.month.any) bits.push(`in ${list(c.month.values.map((m) => MONTHS[m - 1]))}`);
  return `${bits.join(", ").replace(", (", " (")} (UTC)`;
}

/** The next `count` run times after `from`, as Date objects in UTC. */
export function nextRuns(expr, count = 5, from = new Date()) {
  const c = parseCron(expr);
  const has = (f, v) => f.values.includes(v);
  const dayMatches = (d) => {
    const domOk = has(c.dom, d.getUTCDate()), dowOk = has(c.dow, d.getUTCDay());
    if (c.dom.any && c.dow.any) return true;
    if (c.dom.any) return dowOk;
    if (c.dow.any) return domOk;
    return domOk || dowOk; // classic cron: either restriction matches
  };
  const runs = [];
  const t = new Date(Math.floor(from.getTime() / 60000) * 60000 + 60000);
  const limit = from.getTime() + 5 * 366 * 86400000;
  while (runs.length < count && t.getTime() < limit) {
    if (!has(c.month, t.getUTCMonth() + 1) || !dayMatches(t)) { t.setUTCDate(t.getUTCDate() + 1); t.setUTCHours(0, 0, 0, 0); continue; }
    if (!has(c.hour, t.getUTCHours())) { t.setUTCHours(t.getUTCHours() + 1, 0, 0, 0); continue; }
    if (has(c.minute, t.getUTCMinutes())) runs.push(new Date(t));
    t.setUTCMinutes(t.getUTCMinutes() + 1);
  }
  return runs;
}

/** Practical warnings for scheduled jobs. */
export function lintCron(expr) {
  const c = parseCron(expr);
  const notes = [];
  if (c.minute.any && c.hour.any) notes.push({ level: "warn", message: "Runs every minute. Make sure the job finishes well inside 60 seconds and is safe to overlap." });
  if (c.minute.values.length === 1 && c.minute.values[0] === 0 && c.hour.values.length >= 1 && !c.hour.any && c.hour.values.includes(0)) notes.push({ level: "info", message: "Midnight UTC is the busiest minute for scheduled jobs everywhere. An odd minute like 07 spreads load." });
  if (!c.dom.any && c.dom.values.some((d) => d > 28)) notes.push({ level: "warn", message: "Days 29 to 31 don't exist in every month, so some months will skip this run." });
  if (!c.dom.any && !c.dow.any) notes.push({ level: "warn", message: "Both day-of-month and day-of-week are set. Most schedulers run when EITHER matches, which surprises people." });
  if (!c.dow.any) notes.push({ level: "info", message: "Day-of-week numbering differs between some schedulers. Names like MON-FRI avoid ambiguity." });
  notes.push({ level: "info", message: "Cron triggers fire in UTC. Convert from your local time and remember daylight saving shifts." });
  return notes;
}
