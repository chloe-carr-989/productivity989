import { useCallback, useEffect, useState } from "react";
import Calendar from "./Calendar";
import { CLASSES } from "./classes";
import { flattenTasks } from "./tasks";

const KEY_STORAGE = "p989.key";

function loadKey() {
  try { return localStorage.getItem(KEY_STORAGE) || ""; } catch { return ""; }
}

function saveKey(key) {
  try { localStorage.setItem(KEY_STORAGE, key); } catch { /* storage unavailable */ }
}

function fromApi(row) {
  return {
    id: row.id,
    title: row.title || "",
    class: row.course || CLASSES[0],
    status: row.status || "not started",
    length: row.length || "medium",
    due_date: row.due_date ? String(row.due_date).slice(0, 10) : "",
    due_time: row.due_time || "",
    notes: row.notes || "",
    starred: Boolean(row.starred),
    subtasks: flattenTasks(row.subtasks),
  };
}

function toApi(patch) {
  const out = {};
  if ("title" in patch) out.title = patch.title;
  if ("class" in patch) out.course = patch.class;
  if ("status" in patch) out.status = patch.status;
  if ("length" in patch) out.length = patch.length;
  if ("due_date" in patch) out.due_date = patch.due_date ? String(patch.due_date).slice(0, 10) : null;
  if ("due_time" in patch) out.due_time = patch.due_time || null;
  if ("notes" in patch) out.notes = patch.notes;
  if ("starred" in patch) out.starred = Boolean(patch.starred);
  if ("subtasks" in patch) out.subtasks = patch.subtasks;
  return out;
}

class Unauthorized extends Error {}

export default function App() {
  const [key, setKey] = useState(loadKey);
  const [needsKey, setNeedsKey] = useState(false);
  const [items, setItems] = useState([]);
  const [error, setError] = useState("");

  const api = useCallback(async (path, opts = {}) => {
    const res = await fetch(`/api/assignments${path}`, {
      ...opts,
      headers: { "Content-Type": "application/json", "x-app-key": key, ...(opts.headers || {}) },
    });
    if (res.status === 401) throw new Unauthorized();
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new Error((data && data.error) || `request failed: ${res.status}`);
    return data;
  }, [key]);

  const handleError = useCallback((err) => {
    if (err instanceof Unauthorized) { setNeedsKey(true); return; }
    console.error(err);
    setError(err.message || "something went wrong");
  }, []);

  useEffect(() => {
    api("")
      .then((rows) => { setNeedsKey(false); setItems(Array.isArray(rows) ? rows.map(fromApi) : []); })
      .catch(handleError);
  }, [api, handleError]);

  const createAssignment = async (data) => {
    const title = (data.title || "").trim();
    if (!title) return undefined;
    try {
      const item = fromApi(await api("", { method: "POST", body: JSON.stringify(toApi({ ...data, title })) }));
      setItems((prev) => [item, ...prev]);
      return item;
    } catch (err) {
      handleError(err);
      throw err;
    }
  };

  const updateAssignment = async (id, patch) => {
    // Optimistic; finished work is never starred (the server enforces the same)
    setItems((prev) => prev.map((a) => {
      if (a.id !== id) return a;
      const next = { ...a, ...patch };
      return next.status === "done" ? { ...next, starred: false } : next;
    }));
    try {
      // Only the changed fields are sent, so a stale copy can't overwrite newer data
      const updated = await api(`/${id}`, { method: "PUT", body: JSON.stringify(toApi(patch)) });
      setItems((prev) => prev.map((a) => (a.id === id ? fromApi(updated) : a)));
    } catch (err) {
      handleError(err);
    }
  };

  const deleteAssignment = async (id) => {
    setItems((prev) => prev.filter((a) => a.id !== id));
    try {
      await api(`/${id}`, { method: "DELETE" });
    } catch (err) {
      handleError(err);
    }
  };

  if (needsKey) {
    return (
      <form
        className="h-screen flex items-center justify-center"
        onSubmit={(e) => {
          e.preventDefault();
          const value = new FormData(e.currentTarget).get("key") || "";
          saveKey(value);
          setKey(value);
        }}
      >
        <input
          name="key"
          type="password"
          autoFocus
          placeholder="password"
          className="text-sm border border-gray-700 rounded px-3 py-2 bg-gray-800 text-gray-100 placeholder-gray-500"
        />
      </form>
    );
  }

  return (
    <div className="h-screen p-4 flex flex-col gap-2">
      {error ? (
        <div className="text-xs text-red-400 flex items-center gap-2">
          {error}
          <button type="button" onClick={() => setError("")} className="text-gray-500 hover:text-gray-300">×</button>
        </div>
      ) : null}
      <div className="flex-1 min-h-0">
        <Calendar
          assignments={items}
          onAdd={createAssignment}
          onUpdate={updateAssignment}
          onDelete={deleteAssignment}
        />
      </div>
    </div>
  );
}
