// Shared by the API routes (files under api/_lib aren't deployed as routes).
import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { neon } from "@neondatabase/serverless";

const scrypt = promisify(scryptCb);
const COOKIE = "p989_session";
const SESSION_DAYS = 180;
export const NOW = `(now() at time zone 'utc')`;

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const str = (v) => (v == null ? "" : String(v)).trim();

// Tolerates common paste mistakes in the env var: surrounding quotes or whitespace,
// a "DATABASE_URL=" prefix, or Neon's "psql '...'" snippet.
function databaseUrl() {
  const m = /postgres(?:ql)?:\/\/[^\s'"]+/.exec(String(process.env.DATABASE_URL || ""));
  return m ? m[0] : "";
}

let client = null;
function db() {
  if (!client) {
    const url = databaseUrl();
    if (!url) throw new HttpError(500, "server misconfigured: DATABASE_URL");
    client = neon(url);
  }
  return client;
}

// Idempotent; runs once per server instance. Also repairs the table v1 created:
// its timestamps had no database default and its id sequence may lag behind copied rows.
const SCHEMA = [
  `create table if not exists app_user (
     id serial primary key,
     username varchar(40) not null unique,
     pass_hash text not null,
     created_at timestamp not null default ${NOW})`,
  `create table if not exists user_session (
     token_hash char(64) primary key,
     user_id int not null references app_user(id) on delete cascade,
     created_at timestamp not null default ${NOW})`,
  `create table if not exists semester (
     id serial primary key,
     user_id int not null references app_user(id) on delete cascade,
     created_at timestamp not null default ${NOW})`,
  `create table if not exists course (
     id serial primary key,
     semester_id int not null references semester(id) on delete cascade,
     name varchar(80) not null,
     color int not null default 0,
     created_at timestamp not null default ${NOW})`,
  `create table if not exists assignment (
     id serial primary key,
     title varchar(200) not null,
     course varchar(80) not null,
     status varchar(40) not null,
     length varchar(20) not null,
     due_date date,
     due_time varchar(5),
     notes text,
     starred boolean not null default false,
     subtasks text,
     created_at timestamp not null default ${NOW},
     updated_at timestamp not null default ${NOW})`,
  `alter table course add column if not exists active boolean not null default true`,
  `alter table assignment add column if not exists semester_id int references semester(id) on delete cascade`,
  `alter table assignment alter column created_at set default ${NOW}`,
  `alter table assignment alter column updated_at set default ${NOW}`,
  `alter table assignment alter column starred set default false`,
  `create index if not exists assignment_semester_idx on assignment (semester_id)`,
  `create index if not exists course_semester_idx on course (semester_id)`,
  `create index if not exists semester_user_idx on semester (user_id)`,
  `do $$
   declare seq text := pg_get_serial_sequence('assignment', 'id'); top bigint; last bigint;
   begin
     if seq is null then return; end if;
     select max(id) into top from assignment;
     execute format('select last_value from %s', seq) into last;
     if top is not null and top >= last then perform setval(seq, top); end if;
   end $$`,
];

let schemaReady = null;
function ensureSchema(sql) {
  if (!schemaReady) {
    schemaReady = sql.transaction(SCHEMA.map((q) => sql.query(q))).catch((err) => {
      schemaReady = null;
      throw err;
    });
  }
  return schemaReady;
}

// --- Passwords and sessions ---

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, 64);
  return `scrypt$${salt.toString("hex")}$${key.toString("hex")}`;
}

const DUMMY_HASH = `scrypt$${"0".repeat(32)}$${"0".repeat(128)}`;

// Always does the scrypt work, so a missing user takes as long as a wrong password.
export async function checkPassword(password, stored) {
  const [kind, saltHex, keyHex] = String(stored || DUMMY_HASH).split("$");
  if (kind !== "scrypt" || !saltHex || !keyHex) return false;
  const key = await scrypt(password, Buffer.from(saltHex, "hex"), 64);
  const want = Buffer.from(keyHex, "hex");
  return Boolean(stored) && want.length === key.length && timingSafeEqual(key, want);
}

const hashToken = (token) => createHash("sha256").update(token).digest("hex");

function readCookie(req) {
  for (const part of String(req.headers.cookie || "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === COOKIE) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return "";
}

// Secure is fine for `vercel dev` too: browsers accept Secure cookies on http://localhost.
function setCookie(res, value, maxAge) {
  res.setHeader("Set-Cookie",
    `${COOKIE}=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`);
}

async function currentUser(sql, req) {
  const token = readCookie(req);
  if (!token) return null;
  const rows = await sql.query(
    `select u.id, u.username from user_session s join app_user u on u.id = s.user_id
      where s.token_hash = $1 and s.created_at > ${NOW} - interval '${SESSION_DAYS} days'`,
    [hashToken(token)]
  );
  return rows[0] || null;
}

export async function startSession(sql, req, res, userId) {
  const token = randomBytes(32).toString("base64url");
  await sql.query(`insert into user_session (token_hash, user_id) values ($1, $2)`, [hashToken(token), userId]);
  setCookie(res, token, SESSION_DAYS * 86400);
}

export async function endSession(sql, req, res) {
  const token = readCookie(req);
  if (token) await sql.query(`delete from user_session where token_hash = $1`, [hashToken(token)]);
  setCookie(res, "", 0);
}

// --- Route wrapper ---

// handler({ req, res, sql, user, body, id }) returns [status, json]. With auth (the default),
// requests without a valid session get 401 before the handler runs.
export function route(handler, { auth = true } = {}) {
  return async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      const rawId = req.query?.id;
      const id = rawId != null && /^\d+$/.test(String(rawId)) ? Number(rawId) : null;
      if (rawId != null && id === null) throw new HttpError(404, "not found");

      const sql = db();
      await ensureSchema(sql);
      const user = await currentUser(sql, req);
      if (auth && !user) throw new HttpError(401, "not signed in");

      const body = req.body && typeof req.body === "object" ? req.body : {};
      const [status, data] = await handler({ req, res, sql, user, body, id });
      return res.status(status).json(data);
    } catch (err) {
      if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
      console.error(err);
      return res.status(500).json({ error: "server error" });
    }
  };
}
