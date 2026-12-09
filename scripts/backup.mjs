// Saves one user's semesters, courses and assignments to ../backups/<username>-<timestamp>.json
// (next to the repo, so it's never committed). Only reads the database; no passwords or sessions are saved.
//
//   node scripts/backup.mjs <username>
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { neon } from "@neondatabase/serverless";
import { ENV_FILE, readEnvVar } from "./env.mjs";

function fail(msg) {
  console.error(msg);
  process.exit(1);
}

const username = (process.argv[2] || "").toLowerCase();
if (!/^[a-z0-9_.-]{3,40}$/.test(username)) fail("Usage: node scripts/backup.mjs <username>");

const url = readEnvVar(ENV_FILE, "NEON_DATABASE_URL");
if (!/^postgres(ql)?:\/\//.test(url)) fail(`No valid NEON_DATABASE_URL line in ${ENV_FILE}.`);
const sql = neon(url);

// Postgres builds the JSON so dates stay exactly as stored (no timezone shifts), and one
// statement means everything comes from the same moment.
const [data] = await sql.query(
  `select
     (select coalesce(json_agg(s order by s.id), '[]') from semester s where s.user_id = u.id) as semesters,
     (select coalesce(json_agg(c order by c.id), '[]') from course c
        join semester s on s.id = c.semester_id where s.user_id = u.id) as courses,
     (select coalesce(json_agg(a order by a.id), '[]') from assignment a
        join semester s on s.id = a.semester_id where s.user_id = u.id) as assignments
   from app_user u where u.username = $1`,
  [username]
);
if (!data) fail(`No account named "${username}".`);

const now = new Date().toISOString();
const dir = join(import.meta.dirname, "..", "..", "backups");
const file = join(dir, `${username}-${now.replace(/[:.]/g, "-")}.json`);
mkdirSync(dir, { recursive: true });
writeFileSync(file, JSON.stringify({ username, saved_at: now, ...data }, null, 2), { flag: "wx" });
console.log(`Saved ${data.semesters.length} semesters, ${data.courses.length} courses, ${data.assignments.length} assignments to\n${file}`);
