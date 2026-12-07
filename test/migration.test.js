import test from "node:test";
import assert from "node:assert/strict";
import { lintMigration, statements } from "../lib/migration.js";

const ids = (sql) => lintMigration(sql).findings.map((f) => f.id);

test("risky migration is flagged", () => {
  const sql = `create table public.invoices (id uuid primary key, total int);
alter table public.customers add column region text not null;
drop index invoices_total_idx;
create policy "owners read" on public.invoices for select using (true);`;
  const found = ids(sql);
  for (const id of ["create-table-idempotent", "rls-missing", "not-null-no-default", "drop-if-exists", "policy-idempotent"]) assert.ok(found.includes(id), id);
  assert.ok(lintMigration(sql).score < 50);
});

test("safe migration passes", () => {
  const sql = `begin;
create table if not exists public.invoices (id uuid primary key);
alter table public.invoices enable row level security;
drop policy if exists "owners read" on public.invoices;
create policy "owners read" on public.invoices for select using (auth.uid() = id);
create index if not exists invoices_id_idx on public.invoices (id);
commit;`;
  assert.deepEqual(lintMigration(sql).findings.filter((f) => f.level !== "info"), []);
  assert.equal(lintMigration(sql).score, 100);
});

test("security definer without search_path", () => {
  const sql = `create or replace function public.touch() returns void language plpgsql security definer as $$ begin update public.t set a = 1 where id = 1; end; $$;`;
  assert.ok(ids(sql).includes("security-definer-search-path"));
  assert.equal(statements(sql).length, 1);
});

test("ignores comments and strings, keeps line numbers", () => {
  const sql = `-- drop table users;\nselect 'drop table x';\n\ncreate table t (id int);`;
  const f = lintMigration(sql).findings.find((x) => x.id === "create-table-idempotent");
  assert.equal(f.line, 4);
  assert.ok(!ids(sql).includes("destructive"));
});
