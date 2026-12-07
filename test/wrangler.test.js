import test from "node:test";
import assert from "node:assert/strict";
import { deployChecklist, generateVerifyScript, generateWrangler, validateOptions } from "../lib/wrangler.js";

const base = { name: "orders-api", type: "hybrid", domain: "orders.example.com", compatibilityDate: "2026-05-01", kv: ["CACHE"], d1: ["DB"], r2: [], crons: ["*/30 * * * *"] };
const parseJsonc = (s) => JSON.parse(s.replace(/^\s*\/\/.*$/gm, ""));

test("generates valid JSONC with bindings, routes and crons", () => {
  const cfg = parseJsonc(generateWrangler(base));
  assert.equal(cfg.name, "orders-api");
  assert.equal(cfg.main, "src/index.ts");
  assert.equal(cfg.assets.binding, "ASSETS");
  assert.deepEqual(cfg.routes, [{ pattern: "orders.example.com", custom_domain: true }]);
  assert.equal(cfg.kv_namespaces[0].binding, "CACHE");
  assert.equal(cfg.d1_databases[0].database_name, "orders-api-db");
  assert.deepEqual(cfg.triggers.crons, ["*/30 * * * *"]);
  assert.equal(cfg.workers_dev, false);
});

test("static assets config has no main", () => {
  const cfg = parseJsonc(generateWrangler({ name: "docs", type: "assets", compatibilityDate: "2026-05-01" }));
  assert.equal(cfg.main, undefined);
  assert.equal(cfg.assets.directory, "./dist");
});

test("validation catches bad names, domains, bindings and crons", () => {
  const errs = validateOptions({ name: "Bad_Name", type: "assets", domain: "nope", compatibilityDate: "2026-5-1", kv: ["cache"], crons: ["* *"] });
  assert.equal(errs.length, 6);
  assert.deepEqual(validateOptions(base), []);
});

test("verify script is local and never a hosted workflow", () => {
  const s = generateVerifyScript(base);
  assert.match(s, /^#!\/bin\/sh/);
  assert.match(s, /wrangler deploy --dry-run/);
  assert.match(s, /d1 migrations apply orders-api-db --local/);
  assert.doesNotMatch(s, /github|workflow/i);
});

test("checklist mentions zone and rollback", () => {
  const items = deployChecklist(base).join(" ");
  assert.match(items, /example\.com/);
  assert.match(items, /rollback/);
});
