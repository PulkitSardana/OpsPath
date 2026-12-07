// SQL migration linter for Supabase / Postgres. Flags migrations that are not
// idempotent, that can lock or rewrite big tables, or that leave new tables
// exposed without row level security. Static text analysis only.

// Removes comments and string literals so rules don't match inside them,
// while keeping line numbers intact.
export function stripSql(sql) {
  return sql
    .replace(/--[^\n]*/g, (m) => " ".repeat(m.length))
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/'(?:[^']|'')*'/g, (m) => "'" + m.slice(1, -1).replace(/[^\n]/g, " ") + "'");
}

/** Splits into statements with their starting line number. Dollar-quoted bodies are kept whole. */
export function statements(sql) {
  const clean = stripSql(sql);
  const out = [];
  let start = 0, inDollar = null;
  for (let i = 0; i < clean.length; i++) {
    const tag = clean.slice(i).match(/^\$[A-Za-z_]*\$/);
    if (tag) { inDollar = inDollar === tag[0] ? null : inDollar ?? tag[0]; i += tag[0].length - 1; continue; }
    if (clean[i] === ";" && !inDollar) {
      push(start, i);
      start = i + 1;
    }
  }
  push(start, clean.length);
  function push(a, b) {
    const text = clean.slice(a, b);
    if (!text.trim()) return;
    const lead = text.match(/^\s*/)[0];
    const line = clean.slice(0, a + lead.length).split("\n").length;
    out.push({ text: text.trim().replace(/\s+/g, " "), line });
  }
  return out;
}

const RULES = [
  { id: "create-table-idempotent", level: "warn", test: (s) => /^create table (?!if not exists)/i.test(s), message: "CREATE TABLE without IF NOT EXISTS fails if the migration runs twice.", fix: "CREATE TABLE IF NOT EXISTS ..." },
  { id: "create-index-idempotent", level: "warn", test: (s) => /^create (unique )?index (?!if not exists|concurrently if not exists)/i.test(s), message: "CREATE INDEX without IF NOT EXISTS is not re-runnable.", fix: "CREATE INDEX IF NOT EXISTS ..." },
  { id: "drop-if-exists", level: "warn", test: (s) => /^drop (table|index|view|function|type|trigger|policy|schema) (?!if exists)/i.test(s), message: "DROP without IF EXISTS fails when the object is already gone.", fix: "DROP ... IF EXISTS ..." },
  { id: "destructive", level: "bad", test: (s) => /^(drop table|truncate)|alter table .* drop column/i.test(s), message: "Destructive change: data is deleted. Take a backup and ship it in its own reviewed migration.", fix: "Expand and contract: stop using the column, deploy, then drop it later." },
  { id: "not-null-no-default", level: "bad", test: (s) => /alter table .* add column (?!.*\bdefault\b).*\bnot null\b/i.test(s), message: "Adding a NOT NULL column without a DEFAULT fails on tables that already have rows.", fix: "Add it nullable or with a DEFAULT, backfill, then SET NOT NULL." },
  { id: "add-column-idempotent", level: "warn", test: (s) => /alter table .* add column (?!if not exists)/i.test(s), message: "ADD COLUMN without IF NOT EXISTS is not re-runnable.", fix: "ALTER TABLE ... ADD COLUMN IF NOT EXISTS ..." },
  { id: "column-type-rewrite", level: "warn", test: (s) => /alter table .* alter column .* (set data )?type /i.test(s), message: "Changing a column type can rewrite the whole table and hold a lock while it does.", fix: "Add a new column, backfill in batches, then swap." },
  { id: "function-or-replace", level: "warn", test: (s) => /^create function /i.test(s), message: "CREATE FUNCTION without OR REPLACE fails if it already exists.", fix: "CREATE OR REPLACE FUNCTION ..." },
  { id: "security-definer-search-path", level: "bad", test: (s) => /security definer/i.test(s) && !/set search_path/i.test(s), message: "SECURITY DEFINER function without a fixed search_path can be hijacked by objects in other schemas.", fix: "Add SET search_path = '' and schema-qualify names." },
  { id: "grant-anon", level: "warn", test: (s) => /^grant .* to (anon|public)\b/i.test(s), message: "Granting to anon or public exposes this to unauthenticated API callers.", fix: "Grant to authenticated and rely on RLS policies." },
  { id: "update-without-where", level: "bad", test: (s) => /^(update|delete from) (?!.*\bwhere\b)/i.test(s), message: "UPDATE or DELETE without WHERE touches every row.", fix: "Add a WHERE clause, or batch the backfill." },
];

/**
 * Lints a migration. Returns { score, findings } where each finding has
 * { id, level: "bad" | "warn" | "info" | "good", line, message, fix }.
 */
export function lintMigration(sql) {
  const stmts = statements(sql);
  const findings = [];
  const createdTables = [];
  for (const { text, line } of stmts) {
    for (const r of RULES) if (r.test(text)) findings.push({ id: r.id, level: r.level, line, message: r.message, fix: r.fix });
    const t = text.match(/^create table (?:if not exists )?((?:"?\w+"?\.)?"?\w+"?)/i);
    if (t) createdTables.push({ name: t[1].replace(/"/g, ""), line });
    if (/^create policy /i.test(text)) {
      const name = (text.match(/^create policy ("[^"]+"|\w+)/i) || [])[1];
      const dropped = stmts.some((s) => s.line < line && /^drop policy if exists/i.test(s.text) && name && s.text.includes(name));
      if (!dropped) findings.push({ id: "policy-idempotent", level: "warn", line, message: "Postgres has no CREATE POLICY IF NOT EXISTS, so this fails on re-run.", fix: `DROP POLICY IF EXISTS ${name ?? "<name>"} ON <table>; before it.` });
    }
    if (/^create index concurrently/i.test(text)) findings.push({ id: "concurrently-in-transaction", level: "info", line, message: "CONCURRENTLY can't run inside a transaction. Keep it in its own migration file if your tool wraps migrations in one.", fix: "" });
  }
  for (const t of createdTables) {
    const schema = t.name.includes(".") ? t.name.split(".")[0] : "public";
    if (schema !== "public") continue;
    const bare = t.name.split(".").pop();
    const rls = stmts.some((s) => new RegExp(`alter table (if exists )?(public\\.)?"?${bare}"? enable row level security`, "i").test(s.text));
    if (!rls) findings.push({ id: "rls-missing", level: "bad", line: t.line, message: `Table ${bare} is in the public schema without row level security, so the Supabase API can read and write it.`, fix: `ALTER TABLE public.${bare} ENABLE ROW LEVEL SECURITY; then add policies.` });
  }
  if (!/\bbegin\b|\bcommit\b/i.test(stripSql(sql)) && stmts.length > 1) findings.push({ id: "transaction", level: "info", line: 1, message: "No explicit transaction. The Supabase CLI wraps each migration file in one; other runners may not.", fix: "" });
  findings.sort((a, b) => a.line - b.line);
  const penalty = findings.reduce((n, f) => n + (f.level === "bad" ? 20 : f.level === "warn" ? 8 : 0), 0);
  return { score: Math.max(0, 100 - penalty), statements: stmts.length, findings };
}
