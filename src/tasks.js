// Tasks are a flat list: [{ id, text, done, partial }].
// Older data nested children under a parent; flattenTasks turns each child into
// "parent - child" so nothing is lost. A child counts as done when its parent was.

export function createTaskId() {
  return `task_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

// unchecked -> partial -> done -> unchecked
const NEXT_STATE = { unchecked: "partial", partial: "done", done: "unchecked" };

export function taskState(task) {
  if (task?.done) return "done";
  return task?.partial ? "partial" : "unchecked";
}

export function cycleTaskState(task) {
  const next = NEXT_STATE[taskState(task)];
  return { ...task, done: next === "done", partial: next === "partial" };
}

export function flattenTasks(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();

  const walk = (items, prefix, parentDone) => {
    for (const t of items) {
      const own = String(t?.text ?? "").trim();
      const text = prefix ? `${prefix} - ${own}` : own;
      const done = Boolean(t?.done) || parentDone;
      const kids = Array.isArray(t?.children) ? t.children : [];
      if (kids.length) {
        walk(kids, text, done);
        continue;
      }
      const rawId = typeof t?.id === "string" ? t.id.trim() : "";
      const id = rawId && !seen.has(rawId) ? rawId : createTaskId();
      seen.add(id);
      out.push({ id, text, done, partial: !done && Boolean(t?.partial) });
    }
  };

  walk(list, "", false);
  return out;
}
