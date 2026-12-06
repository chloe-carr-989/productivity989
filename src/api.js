export class Unauthorized extends Error {}

// JSON fetch against /api. The session is an HttpOnly cookie, so there's nothing to attach here.
export async function api(path, { method = "GET", body } = {}) {
  const res = await fetch(`/api/${path}`, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  if (res.status === 401 && path !== "auth") throw new Unauthorized();
  if (!res.ok) throw new Error((data && data.error) || `request failed: ${res.status}`);
  return data;
}
