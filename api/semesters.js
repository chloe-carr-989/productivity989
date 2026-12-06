// /api/semesters  GET: the user's semesters (oldest first) with their courses.
//                 POST: start a new, empty semester ("clear courses"): every course is taken off the
//                 calendar, but all of them stay in "all courses".
import { route } from "./_lib/server.js";

export default route(async ({ req, sql, user }) => {
  if (req.method === "POST") {
    const [, rows] = await sql.transaction((tx) => [
      tx.query(`update course c set active = false from semester s where s.id = c.semester_id and s.user_id = $1`, [user.id]),
      tx.query(`insert into semester (user_id) values ($1) returning id`, [user.id]),
    ]);
    return [201, { id: rows[0].id, courses: [] }];
  }
  if (req.method !== "GET") return [405, { error: "method not allowed" }];

  let semesters = await sql.query(`select id from semester where user_id = $1 order by id`, [user.id]);
  if (!semesters.length) {
    semesters = await sql.query(`insert into semester (user_id) values ($1) returning id`, [user.id]);
  }
  const courses = await sql.query(
    `select c.id, c.semester_id, c.name, c.color, c.active from course c join semester s on s.id = c.semester_id
      where s.user_id = $1 order by c.id`,
    [user.id]
  );
  return [200, semesters.map((s) => ({
    id: s.id,
    courses: courses.filter((c) => c.semester_id === s.id).map(({ id, name, color, active }) => ({ id, name, color, active })),
  }))];
});
