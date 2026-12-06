// Gives the assignments that belong to no one (everything from before accounts existed) to one user:
// they go into that user's latest semester, and a course is created for each class name they use.
//
//   node scripts/claim.mjs <username>            preview only, changes nothing
//   node scripts/claim.mjs <username> --apply    do it
//
// Sign up on the site first; that also creates the tables this needs.
import { neon } from "@neondatabase/serverless";
import { ENV_FILE, readEnvVar } from "./env.mjs";

// Fall 2026 class colors, as indexes into PRESETS in src/colors.js
const COLORS = {
  "Project Team": 0, SSG: 1, "AI Agents": 2, "Data Visualization": 3,
  "Pen Testing": 4, "Magic Toybox": 7, Stats: 9, "Applied ML": 12,
};
const PRESET_COUNT = 15;

function fail(msg) {
  console.error(msg);
  process.exit(1);
}

const args = process.argv.slice(2);
const APPLY = args.includes("--apply") || process.env.npm_config_apply === "true";
const username = (args.find((a) => !a.startsWith("--")) || "").toLowerCase();
if (!username) fail("Usage: node scripts/claim.mjs <username> [--apply]");

const url = readEnvVar(ENV_FILE, "NEON_DATABASE_URL");
if (!/^postgres(ql)?:\/\//.test(url)) fail(`No valid NEON_DATABASE_URL line in ${ENV_FILE}.`);
const sql = neon(url);

const hasUsers = (await sql.query(`select to_regclass('public.app_user') is not null as ok`))[0].ok;
if (!hasUsers) fail("No accounts table yet. Deploy the new version and sign up on the site first.");

const user = (await sql.query(`select id from app_user where username = $1`, [username]))[0];
if (!user) fail(`No account named "${username}". Sign up on the site first.`);
const semester = (await sql.query(`select id from semester where user_id = $1 order by id desc limit 1`, [user.id]))[0];
if (!semester) fail("That account has no semester yet; reload the site once and retry.");

const unclaimed = await sql.query(`select course from assignment where semester_id is null`);
if (!unclaimed.length) {
  console.log("Nothing to claim: every assignment already belongs to someone.");
  process.exit(0);
}

const existing = await sql.query(`select name, color from course where semester_id = $1`, [semester.id]);
const have = new Set(existing.map((c) => c.name.toLowerCase()));
const used = new Set(existing.map((c) => c.color));
const newCourses = [];
for (const name of [...new Set(unclaimed.map((a) => a.course))]) {
  if (have.has(name.toLowerCase())) continue;
  let color = COLORS[name];
  if (color === undefined || used.has(color)) {
    color = [...Array(PRESET_COUNT).keys()].find((i) => !used.has(i)) ?? 0;
  }
  used.add(color);
  newCourses.push({ name, color });
}

console.log(`Give ${unclaimed.length} assignments to "${username}" (their semester ${semester.id}).`);
console.log(newCourses.length ? `Create courses: ${newCourses.map((c) => c.name).join(", ")}` : "No new courses needed.");
if (!APPLY) {
  console.log("\nPreview only; nothing changed. Add --apply to do it.");
  process.exit(0);
}

await sql.transaction([
  ...newCourses.map((c) => sql.query(`insert into course (semester_id, name, color) values ($1, $2, $3)`, [semester.id, c.name, c.color])),
  sql.query(`update assignment set semester_id = $1 where semester_id is null`, [semester.id]),
]);
console.log("Done.");
