// /api/assignments and /api/assignments/:id (rewritten to ?id= in vercel.json).
// Every query is scoped to the signed-in user through the assignment's semester.
import { NOW, route, str } from "./_lib/server.js";

const COLUMNS = `
  a.id, a.semester_id, a.title, a.course, a.status, a.length,
  coalesce(to_char(a.due_date, 'YYYY-MM-DD'), '') as due_date,
  coalesce(a.due_time, '') as due_time,
  coalesce(a.notes, '') as notes,
  a.starred, a.subtasks`;

function toDict(r) {
  let subtasks = [];
  try { subtasks = r.subtasks ? JSON.parse(r.subtasks) : []; } catch { subtasks = []; }
  return { ...r, starred: Boolean(r.starred), subtasks };
}

const parseDate = (v) => {
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(str(v));
  return m && !Number.isNaN(Date.parse(m[1])) ? m[1] : null;
};

async function list(sql, user) {
  const rows = await sql.query(
    `select ${COLUMNS} from assignment a join semester s on s.id = a.semester_id
      where s.user_id = $1 order by a.due_date is null, a.due_date, a.created_at`,
    [user.id]
  );
  return [200, rows.map(toDict)];
}

async function create(sql, user, body) {
  const title = str(body.title), course = str(body.course), status = str(body.status), length = str(body.length);
  if (!title || !course || !status || !length) {
    return [400, { error: "missing required fields: title, course, status, length" }];
  }
  const rows = await sql.query(
    `insert into assignment as a
       (semester_id, title, course, status, length, due_date, due_time, notes, starred, subtasks, created_at, updated_at)
     select $1::int, $2::text, $3::text, $4::text, $5::text, $6::date, $7::text, $8::text, $9::boolean, $10::text, ${NOW}, ${NOW}
      where exists (select 1 from semester where id = $1::int and user_id = $11)
     returning ${COLUMNS}`,
    [Number(body.semester_id) || 0, title, course, status, length, parseDate(body.due_date), str(body.due_time) || null,
     str(body.notes), Boolean(body.starred), Array.isArray(body.subtasks) ? JSON.stringify(body.subtasks) : null, user.id]
  );
  return rows.length ? [201, toDict(rows[0])] : [404, { error: "semester not found" }];
}

async function update(sql, user, id, body) {
  const sets = [];
  const vals = [];
  const add = (col, v) => { vals.push(v); sets.push(`${col} = $${vals.length}`); };

  // Blank required fields are ignored rather than cleared.
  for (const col of ["title", "course", "status", "length"]) {
    if (col in body && str(body[col])) add(col, str(body[col]));
  }
  if ("semester_id" in body && Number(body.semester_id)) {
    // Only into one of this user's semesters; anything else leaves it where it is
    vals.push(Number(body.semester_id), user.id);
    sets.push(`semester_id = coalesce((select id from semester where id = $${vals.length - 1}::int and user_id = $${vals.length}), a.semester_id)`);
  }
  if ("due_date" in body) add("due_date", parseDate(body.due_date));
  if ("due_time" in body) add("due_time", str(body.due_time) || null);
  if ("notes" in body) add("notes", str(body.notes));
  if ("starred" in body) add("starred", Boolean(body.starred));
  if ("subtasks" in body) add("subtasks", body.subtasks == null ? null : JSON.stringify(body.subtasks));
  sets.push(`updated_at = ${NOW}`);
  vals.push(id, user.id);
  const owned = `a.id = $${vals.length - 1} and s.id = a.semester_id and s.user_id = $${vals.length}`;

  // Finished work is never starred. SET sees the old row, so this is a second statement.
  const rows = await sql.transaction((tx) => [
    tx.query(`update assignment a set ${sets.join(", ")} from semester s where ${owned}`, vals),
    tx.query(`update assignment a set starred = false from semester s
               where a.id = $1 and a.status = 'done' and s.id = a.semester_id and s.user_id = $2`, [id, user.id]),
    tx.query(`select ${COLUMNS} from assignment a join semester s on s.id = a.semester_id
               where a.id = $1 and s.user_id = $2`, [id, user.id]),
  ]);
  const row = rows[2][0];
  return row ? [200, toDict(row)] : [404, { error: "not found" }];
}

async function remove(sql, user, id) {
  const rows = await sql.query(
    `delete from assignment a using semester s
      where a.id = $1 and s.id = a.semester_id and s.user_id = $2 returning a.id`,
    [id, user.id]
  );
  return rows.length ? [200, { message: "deleted" }] : [404, { error: "not found" }];
}

export default route(({ req, sql, user, body, id }) => {
  if (id === null && req.method === "GET") return list(sql, user);
  if (id === null && req.method === "POST") return create(sql, user, body);
  if (id !== null && req.method === "PUT") return update(sql, user, id, body);
  if (id !== null && req.method === "DELETE") return remove(sql, user, id);
  return [405, { error: "method not allowed" }];
});
