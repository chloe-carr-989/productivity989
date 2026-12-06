// /api/auth  GET: who's signed in.  POST { action: "signup" | "login" | "logout", username, password }
import { checkPassword, endSession, hashPassword, route, startSession, str } from "./_lib/server.js";

export default route(async ({ req, res, sql, user, body }) => {
  if (req.method === "GET") return user ? [200, { username: user.username }] : [401, { error: "not signed in" }];
  if (req.method !== "POST") return [405, { error: "method not allowed" }];

  if (body.action === "logout") {
    await endSession(sql, req, res);
    return [200, {}];
  }

  const username = str(body.username).toLowerCase();
  const password = String(body.password || "");

  if (body.action === "signup") {
    if (!/^[a-z0-9_.-]{3,40}$/.test(username)) {
      return [400, { error: "username: 3-40 letters, numbers, dots, dashes or underscores" }];
    }
    if (password.length < 8) return [400, { error: "password must be at least 8 characters" }];
    const rows = await sql.query(
      `insert into app_user (username, pass_hash) values ($1, $2) on conflict (username) do nothing returning id`,
      [username, await hashPassword(password)]
    );
    if (!rows.length) return [409, { error: "that username is taken" }];
    await sql.query(`insert into semester (user_id) values ($1)`, [rows[0].id]);
    await startSession(sql, req, res, rows[0].id);
    return [201, { username }];
  }

  if (body.action === "login") {
    const rows = await sql.query(`select id, pass_hash from app_user where username = $1`, [username]);
    if (!(await checkPassword(password, rows[0]?.pass_hash))) return [401, { error: "wrong username or password" }];
    await startSession(sql, req, res, rows[0].id);
    return [200, { username }];
  }

  return [400, { error: "unknown action" }];
}, { auth: false });
