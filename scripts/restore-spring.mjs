// Brings back the Spring 2026 assignments that `npm run migrate` removed, from its backup file,
// as that account's Semester 1. Their current semester (Fall 2026) becomes Semester 2 and stays on the
// calendar; the restored courses start hidden (turn them on from "view all courses").
//
//   node scripts/restore-spring.mjs <username>            preview only, changes nothing
//   node scripts/restore-spring.mjs <username> --apply    do it
//   ... --backup <file.json>                              use a specific backup (default: newest one found)
//
// Semesters are ordered by id, so it adds a new semester, moves the current courses and assignments
// into it, and fills the old (lower) id with the restored ones. All in one transaction.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { neon } from "@neondatabase/serverless";
import { CLASSES } from "../src/classes.js";
import { flattenTasks } from "../src/tasks.js";
import { ENV_FILE, readEnvVar } from "./env.mjs";

function fail(msg) {
  console.error(msg);
  process.exit(1);
}

const args = process.argv.slice(2);
const APPLY = args.includes("--apply") || process.env.npm_config_apply === "true";
const backupArg = args.includes("--backup") ? args[args.indexOf("--backup") + 1] : "";
const username = (args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--backup") || "").toLowerCase();
if (!username) fail("Usage: node scripts/restore-spring.mjs <username> [--apply] [--backup <file>]");

// --- The backup ---
function newestBackup() {
  const dirs = ["../backups/", "../../backups/"].map((p) => fileURLToPath(new URL(p, import.meta.url)));
  const files = dirs.filter(existsSync).flatMap((d) =>
    readdirSync(d).filter((f) => f.endsWith(".json")).map((f) => ({ path: d + f, name: f })));
  return files.sort((a, b) => a.name.localeCompare(b.name)).at(-1)?.path || "";
}
const backupFile = backupArg || newestBackup();
if (!backupFile || !existsSync(backupFile)) fail("No backup file found; pass --backup <file.json>.");
const backup = JSON.parse(readFileSync(backupFile, "utf8"));
const spring = (backup.assignment || []).filter((a) => !CLASSES.includes(a.course));
if (!spring.length) fail(`No non-Fall-2026 assignments in ${backupFile}.`);

const names = [...new Set(spring.map((a) => a.course))].sort();
const parse = (s) => { try { return typeof s === "string" ? JSON.parse(s) : s || []; } catch { return []; } };
const day = (v) => (v ? String(v).slice(0, 10) : null); // backup dates are local midnight, so the first 10 chars are the day

// --- The account ---
const url = readEnvVar(ENV_FILE, "NEON_DATABASE_URL");
if (!/^postgres(ql)?:\/\//.test(url)) fail(`No valid NEON_DATABASE_URL line in ${ENV_FILE}.`);
const sql = neon(url);

const user = (await sql.query(`select id from app_user where username = $1`, [username]))[0];
if (!user) fail(`No account named "${username}".`);
const semesters = await sql.query(`select id from semester where user_id = $1 order by id`, [user.id]);
if (semesters.length !== 1) {
  fail(`"${username}" has ${semesters.length} semesters; this script expects exactly one (the current one).`);
}
const oldId = semesters[0].id;
const clash = await sql.query(
  `select c.name from course c join semester s on s.id = c.semester_id where s.user_id = $1 and c.name = any($2)`,
  [user.id, names]
);
if (clash.length) fail(`Already restored? These courses exist: ${clash.map((c) => c.name).join(", ")}`);

console.log(`Backup: ${backupFile}`);
console.log(`Restore ${spring.length} assignments as Semester 1 for "${username}":`);
for (const n of names) console.log(`  ${n.padEnd(16)} ${spring.filter((a) => a.course === n).length}`);
console.log(`Current courses and assignments move from semester id ${oldId} to a new one (Semester 2).`);
if (!APPLY) {
  console.log("\nPreview only; nothing changed. Add --apply to do it.");
  process.exit(0);
}

// --- Apply ---
const newId = `(select max(id) from semester where user_id = ${Number(user.id)})`;
await sql.transaction([
  sql.query(`alter table course add column if not exists active boolean not null default true`),
  sql.query(`insert into semester (user_id) values ($1)`, [user.id]),
  sql.query(`update course set semester_id = ${newId} where semester_id = $1`, [oldId]),
  sql.query(`update assignment set semester_id = ${newId} where semester_id = $1`, [oldId]),
  ...names.map((name, i) =>
    sql.query(`insert into course (semester_id, name, color, active) values ($1, $2, $3, false)`, [oldId, name, i])),
  ...spring.map((a) =>
    sql.query(
      `insert into assignment (semester_id, title, course, status, length, due_date, due_time, notes, starred, subtasks, created_at, updated_at)
       values ($1, $2, $3, $4, $5, $6::date, $7, $8, $9, $10, coalesce($11::timestamp, now() at time zone 'utc'), coalesce($12::timestamp, now() at time zone 'utc'))`,
      [oldId, a.title, a.course, a.status, a.length, day(a.due_date), a.due_time || null, a.notes || "",
       Boolean(a.starred) && a.status !== "done", JSON.stringify(flattenTasks(parse(a.subtasks))),
       a.created_at ? String(a.created_at).replace("Z", "") : null, a.updated_at ? String(a.updated_at).replace("Z", "") : null]
    )),
]);
console.log("Done. Reload the site; turn the old courses on from \"view all courses\" to see them on the calendar.");
