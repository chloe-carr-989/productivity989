// Vercel function: /api/assignments and /api/assignments/:id (rewritten to ?id= in vercel.json).
// Same JSON shape as v1's API, against v2's own Neon database.
import { timingSafeEqual } from "node:crypto";
import { neon } from "@neondatabase/serverless";

const COLUMNS = `
  id, title, course, status, length,
  coalesce(to_char(due_date, 'YYYY-MM-DD'), '') as due_date,
  coalesce(due_time, '') as due_time,
  coalesce(notes, '') as notes,
  starred, subtasks`;

function toDict(r) {
  let subtasks = [];
  try { subtasks = r.subtasks ? JSON.parse(r.subtasks) : []; } catch { subtasks = []; }
  return { ...r, starred: Boolean(r.starred), subtasks };
}

const str = (v) => (v == null ? "" : String(v)).trim();
const parseDate = (v) => {
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(str(v));
  return m && !Number.isNaN(Date.parse(m[1])) ? m[1] : null;
};

// When APP_PASSWORD is set, every request must send it in the x-app-key header.
function authorized(req) {
  const expected = process.env.APP_PASSWORD;
  if (!expected) return true;
  const given = Buffer.from(String(req.headers["x-app-key"] || ""));
  const want = Buffer.from(expected);
  return given.length === want.length && timingSafeEqual(given, want);
}

async function list(sql) {
  const rows = await sql.query(`select ${COLUMNS} from assignment order by due_date is null, due_date, created_at`);
  return [200, rows.map(toDict)];
}

async function create(sql, body) {
  const title = str(body.title), course = str(body.course), status = str(body.status), length = str(body.length);
  if (!title || !course || !status || !length) {
    return [400, { error: "missing required fields: title, course, status, length" }];
  }
  const rows = await sql.query(
    `insert into assignment (title, course, status, length, due_date, due_time, notes, starred, subtasks)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     returning ${COLUMNS}`,
    [title, course, status, length, parseDate(body.due_date), str(body.due_time) || null, str(body.notes),
     Boolean(body.starred), Array.isArray(body.subtasks) ? JSON.stringify(body.subtasks) : null]
  );
  return [201, toDict(rows[0])];
}

async function update(sql, id, body) {
  const sets = [];
  const vals = [];
  const add = (col, v) => { vals.push(v); sets.push(`${col} = $${vals.length}`); };

  // Blank required fields are ignored rather than cleared.
  for (const col of ["title", "course", "status", "length"]) {
    if (col in body && str(body[col])) add(col, str(body[col]));
  }
  if ("due_date" in body) add("due_date", parseDate(body.due_date));
  if ("due_time" in body) add("due_time", str(body.due_time) || null);
  if ("notes" in body) add("notes", str(body.notes));
  if ("starred" in body) add("starred", Boolean(body.starred));
  if ("subtasks" in body) add("subtasks", body.subtasks == null ? null : JSON.stringify(body.subtasks));
  sets.push(`updated_at = now() at time zone 'utc'`);
  vals.push(id);

  // Finished work is never starred. SET sees the old row, so this is a second statement.
  const rows = await sql.transaction((tx) => [
    tx.query(`update assignment set ${sets.join(", ")} where id = $${vals.length}`, vals),
    tx.query(`update assignment set starred = false where id = $1 and status = 'done'`, [id]),
    tx.query(`select ${COLUMNS} from assignment where id = $1`, [id]),
  ]);
  const row = rows[2][0];
  return row ? [200, toDict(row)] : [404, { error: "not found" }];
}

async function remove(sql, id) {
  const rows = await sql.query(`delete from assignment where id = $1 returning id`, [id]);
  return rows.length ? [200, { message: "deleted" }] : [404, { error: "not found" }];
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (!authorized(req)) return res.status(401).json({ error: "unauthorized" });

  const sql = neon(process.env.DATABASE_URL);
  const rawId = req.query.id;
  const id = rawId != null && /^\d+$/.test(String(rawId)) ? Number(rawId) : null;
  if (rawId != null && id === null) return res.status(404).json({ error: "not found" });
  const body = req.body && typeof req.body === "object" ? req.body : {};

  try {
    let result;
    if (id === null && req.method === "GET") result = await list(sql);
    else if (id === null && req.method === "POST") result = await create(sql, body);
    else if (id !== null && req.method === "PUT") result = await update(sql, id, body);
    else if (id !== null && req.method === "DELETE") result = await remove(sql, id);
    else result = [405, { error: "method not allowed" }];
    return res.status(result[0]).json(result[1]);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "server error" });
  }
}
