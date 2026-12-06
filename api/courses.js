// /api/courses       POST { semester_id, name, color }
// /api/courses/:id   PUT { name?, color?, active? }  (active = shown on the calendar)
//                    (renaming also renames that course on its semester's assignments)
import { HttpError, NOW, route, str } from "./_lib/server.js";

const PRESET_COUNT = 15;

function parseColor(v) {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0 || n >= PRESET_COUNT) throw new HttpError(400, "color must be 0-14");
  return n;
}

function parseName(v) {
  const name = str(v).slice(0, 80);
  if (!name) throw new HttpError(400, "name is required");
  return name;
}

export default route(async ({ req, sql, user, body, id }) => {
  if (id === null && req.method === "POST") {
    const rows = await sql.query(
      `insert into course (semester_id, name, color)
       select $1::int, $2::text, $3::int where exists (select 1 from semester where id = $1::int and user_id = $4)
       returning id, name, color, active`,
      [Number(body.semester_id) || 0, parseName(body.name), parseColor(body.color ?? 0), user.id]
    );
    return rows.length ? [201, rows[0]] : [404, { error: "semester not found" }];
  }

  if (id !== null && req.method === "PUT") {
    const name = "name" in body ? parseName(body.name) : null;
    const color = "color" in body ? parseColor(body.color) : null;
    const active = "active" in body ? Boolean(body.active) : null;
    // The first statement still sees the old course name.
    const results = await sql.transaction((tx) => [
      tx.query(
        `update assignment a set course = $1::text, updated_at = ${NOW}
           from course c join semester s on s.id = c.semester_id
          where $1::text is not null and c.id = $2 and s.user_id = $3
            and a.semester_id = c.semester_id and a.course = c.name`,
        [name, id, user.id]
      ),
      tx.query(
        `update course c set name = coalesce($1::text, c.name), color = coalesce($2::int, c.color),
                           active = coalesce($5::boolean, c.active)
           from semester s where c.id = $3 and s.id = c.semester_id and s.user_id = $4
         returning c.id, c.name, c.color, c.active`,
        [name, color, id, user.id, active]
      ),
    ]);
    const row = results[1][0];
    return row ? [200, row] : [404, { error: "not found" }];
  }

  return [405, { error: "method not allowed" }];
});
