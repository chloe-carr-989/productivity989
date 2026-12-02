// Slims the Neon database (NEON_DATABASE_URL in ~/.secrets/productivity.env) down to what v2 uses.
//
//   npm run migrate                                     preview only, changes nothing
//   npm run migrate -- --apply                          do it
//   npm run migrate -- --apply --drop-other-tables      also drop every table except `assignment`
//
// With --apply it first saves every table to backups/<timestamp>.json (gitignored), then in one
// transaction: deletes assignments that aren't Fall 2026 classes and flattens nested tasks to
// "parent - child". Only the env file is read for the URL (never shell variables); it's never printed.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { neon } from "@neondatabase/serverless";
import { CLASSES } from "../src/classes.js";
import { flattenTasks } from "../src/tasks.js";

const ENV_FILE = process.env.PRODUCTIVITY_ENV || join(homedir(), ".secrets", "productivity.env");
// PowerShell drops npm's "--" separator, so npm keeps the flags as its own config
// (npm_config_*). Accept them either way.
const flag = (name) =>
  process.argv.includes(`--${name}`) || process.env[`npm_config_${name.replace(/-/g, "_")}`] === "true";
const APPLY = flag("apply");
const DROP_OTHERS = flag("drop-other-tables");

function fail(...lines) {
  for (const line of lines) console.error(line);
  process.exit(1);
}

// Value of one active (not commented-out) KEY=VALUE line.
function readEnvVar(path, name) {
  if (!existsSync(path)) return "";
  const re = new RegExp(`^\\s*(?:export\\s+)?${name}\\s*=\\s*(.*?)\\s*$`);
  let value = "";
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = re.exec(line);
    if (m) value = m[1];
  }
  if (value.length >= 2 && (value[0] === '"' || value[0] === "'") && value.at(-1) === value[0]) {
    value = value.slice(1, -1);
  }
  return value;
}

const DATABASE_URL = readEnvVar(ENV_FILE, "NEON_DATABASE_URL");
if (!/^postgres(ql)?:\/\//.test(DATABASE_URL)) fail(`No valid NEON_DATABASE_URL line in ${ENV_FILE}.`);

const sql = neon(DATABASE_URL);
const ident = (name) => `"${name.replace(/"/g, '""')}"`;

// --- Look at what's there ---
const tables = (await sql.query(
  `select table_name from information_schema.tables
    where table_schema = 'public' and table_type = 'BASE TABLE' order by table_name`
)).map((r) => r.table_name);
if (!tables.includes("assignment")) fail("No `assignment` table in this database; nothing to do.");

const counts = {};
for (const t of tables) counts[t] = (await sql.query(`select count(*)::int as n from ${ident(t)}`))[0].n;

const assignments = await sql.query(`select id, course, subtasks from assignment`);
const toDelete = assignments.filter((a) => !CLASSES.includes(a.course));
const deleteByClass = {};
for (const a of toDelete) deleteByClass[a.course] = (deleteByClass[a.course] || 0) + 1;

const parse = (s) => { try { return s ? JSON.parse(s) : []; } catch { return []; } };
const toFlatten = assignments
  .filter((a) => CLASSES.includes(a.course))
  .map((a) => ({ id: a.id, before: a.subtasks, after: JSON.stringify(flattenTasks(parse(a.subtasks))) }))
  .filter((a) => parse(a.before).some((t) => Array.isArray(t?.children) && t.children.length));

const others = tables.filter((t) => t !== "assignment");

console.log("Tables now:");
for (const t of tables) console.log(`  ${t.padEnd(24)} ${counts[t]} rows`);
console.log("\nPlan:");
console.log(`  keep ${assignments.length - toDelete.length} Fall 2026 assignments`);
console.log(`  delete ${toDelete.length} other assignments` +
  (toDelete.length ? `: ${Object.entries(deleteByClass).map(([c, n]) => `${c} ${n}`).join(", ")}` : ""));
console.log(`  flatten nested tasks on ${toFlatten.length} assignments`);
if (others.length) {
  console.log(DROP_OTHERS
    ? `  DROP tables: ${others.join(", ")}`
    : `  keep other tables (${others.join(", ")}); add --drop-other-tables to drop them`);
}

if (!APPLY) {
  console.log("\nPreview only; nothing changed. Run `npm run migrate -- --apply` to do it.");
  process.exit(0);
}

// --- Backup everything first ---
const backup = {};
for (const t of tables) backup[t] = await sql.query(`select * from ${ident(t)}`);
const dir = new URL("../backups/", import.meta.url);
mkdirSync(dir, { recursive: true });
const file = new URL(`${new Date().toISOString().replace(/[:.]/g, "-")}.json`, dir);
writeFileSync(file, JSON.stringify(backup, null, 2));
console.log(`\nBackup of all ${tables.length} tables saved to backups/${file.pathname.split("/").pop()}`);

// --- Apply in one transaction ---
const queries = [
  sql.query(`delete from assignment where not (course = any($1))`, [CLASSES]),
  ...toFlatten.map((a) => sql.query(`update assignment set subtasks = $1 where id = $2`, [a.after, a.id])),
  // One statement so foreign keys between the dropped tables (e.g. session -> grade_class) are fine.
  // No CASCADE: anything outside this list that depends on them makes the whole run roll back.
  ...(DROP_OTHERS && others.length ? [sql.query(`drop table ${others.map(ident).join(", ")}`)] : []),
];
await sql.transaction(queries);

console.log(`Done: deleted ${toDelete.length}, flattened ${toFlatten.length}` +
  (DROP_OTHERS && others.length ? `, dropped ${others.length} tables` : "") + ".");
