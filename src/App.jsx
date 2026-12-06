import { useCallback, useEffect, useMemo, useState } from "react";
import Archive from "./Archive";
import Calendar, { getWeekStart } from "./Calendar";
import Icon from "./Icon";
import Login from "./Login";
import { Unauthorized, api } from "./api";
import { sortRainbow } from "./colors";
import { flattenTasks } from "./tasks";

function fromApi(row) {
  return {
    id: row.id,
    semester_id: row.semester_id,
    title: row.title || "",
    class: row.course || "",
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
  if ("semester_id" in patch) out.semester_id = patch.semester_id;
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

export default function App() {
  const [user, setUser] = useState(undefined); // undefined while checking, null when signed out
  const [semesters, setSemesters] = useState([]);
  const [items, setItems] = useState([]);
  const [view, setView] = useState("calendar");
  const [viewDate, setViewDate] = useState(() => getWeekStart(new Date()));
  const [error, setError] = useState("");

  const handleError = useCallback((err) => {
    if (err instanceof Unauthorized) { setUser(null); return; }
    console.error(err);
    setError(err.message || "something went wrong");
  }, []);

  useEffect(() => {
    api("auth").then(setUser).catch(() => setUser(null));
  }, []);

  useEffect(() => {
    if (!user) return;
    Promise.all([api("semesters"), api("assignments")])
      .then(([sems, rows]) => {
        setSemesters(sems);
        setItems(rows.map(fromApi));
      })
      .catch(handleError);
  }, [user, handleError]);

  // New courses go into the latest semester. The calendar shows every active course, from any semester,
  // and the assignments filed under it (an assignment belongs to a course by semester + course name).
  const latestId = semesters.at(-1)?.id ?? null;
  const courses = useMemo(
    () => sortRainbow(semesters.flatMap((s) => s.courses.filter((c) => c.active).map((c) => ({ ...c, semester_id: s.id })))),
    [semesters]
  );
  const shownItems = useMemo(() => {
    const keys = new Set(courses.map((c) => `${c.semester_id}|${c.name}`));
    return items.filter((a) => keys.has(`${a.semester_id}|${a.class}`));
  }, [items, courses]);
  const semesterOf = (name) => courses.find((c) => c.name === name)?.semester_id ?? latestId;

  const createAssignment = async (data) => {
    const title = (data.title || "").trim();
    if (!title) return undefined;
    try {
      const body = toApi({ ...data, title, semester_id: semesterOf(data.class) });
      const item = fromApi(await api("assignments", { method: "POST", body }));
      setItems((prev) => [item, ...prev]);
      return item;
    } catch (err) {
      handleError(err);
      throw err;
    }
  };

  const updateAssignment = async (id, patch) => {
    // Moving to a course from another semester moves the assignment to that semester
    if ("class" in patch) patch = { ...patch, semester_id: semesterOf(patch.class) };
    // Optimistic; finished work is never starred (the server enforces the same)
    setItems((prev) => prev.map((a) => {
      if (a.id !== id) return a;
      const next = { ...a, ...patch };
      return next.status === "done" ? { ...next, starred: false } : next;
    }));
    try {
      // Only the changed fields are sent, so a stale copy can't overwrite newer data
      const updated = await api(`assignments/${id}`, { method: "PUT", body: toApi(patch) });
      setItems((prev) => prev.map((a) => (a.id === id ? fromApi(updated) : a)));
    } catch (err) {
      handleError(err);
    }
  };

  const deleteAssignment = async (id) => {
    setItems((prev) => prev.filter((a) => a.id !== id));
    try {
      await api(`assignments/${id}`, { method: "DELETE" });
    } catch (err) {
      handleError(err);
    }
  };

  const setCourses = (semId, fn) =>
    setSemesters((prev) => prev.map((s) => (s.id === semId ? { ...s, courses: fn(s.courses) } : s)));

  const findCourse = (id) => {
    for (const s of semesters) {
      const c = s.courses.find((x) => x.id === id);
      if (c) return { semId: s.id, course: c };
    }
    return null;
  };

  const addCourse = async ({ name, color }) => {
    const semId = latestId;
    try {
      const course = await api("courses", { method: "POST", body: { semester_id: semId, name, color } });
      setCourses(semId, (list) => [...list, course]);
    } catch (err) {
      handleError(err);
    }
  };

  // Saved one course at a time; works for any semester's course
  const updateCourse = async (id, patch) => {
    const found = findCourse(id);
    if (!found) return;
    const { semId, course: old } = found;
    setCourses(semId, (list) => list.map((c) => (c.id === id ? { ...c, ...patch } : c)));
    if (patch.name && patch.name !== old.name) {
      setItems((prev) => prev.map((a) => (a.semester_id === semId && a.class === old.name ? { ...a, class: patch.name } : a)));
    }
    try {
      await api(`courses/${id}`, { method: "PUT", body: patch });
    } catch (err) {
      handleError(err);
    }
  };

  // Starts a new, empty semester and takes every course off the calendar; they all stay in "all courses"
  const clearCourses = async () => {
    try {
      const sem = await api("semesters", { method: "POST" });
      setSemesters((prev) => [...prev.map((s) => ({ ...s, courses: s.courses.map((c) => ({ ...c, active: false })) })), sem]);
      setViewDate(getWeekStart(new Date()));
    } catch (err) {
      handleError(err);
    }
  };

  // From "all courses": save only the courses whose checkmark changed
  const setActiveCourses = (activeIds) => {
    for (const s of semesters) {
      for (const c of s.courses) {
        if (c.active !== activeIds.has(c.id)) updateCourse(c.id, { active: activeIds.has(c.id) });
      }
    }
    setView("calendar");
  };

  const signOut = async () => {
    try { await api("auth", { method: "POST", body: { action: "logout" } }); } catch { /* signed out anyway */ }
    setUser(null);
    setSemesters([]);
    setItems([]);
    setView("calendar");
  };

  if (user === undefined) return null;
  if (!user) return <Login onSignedIn={setUser} />;

  return (
    <div className="h-[100dvh] px-2 md:p-4 flex flex-col gap-2">
      {error ? (
        <div className="text-xs text-red-400 flex items-center gap-2 pt-1.5 md:pt-0">
          {error}
          <button type="button" onClick={() => setError("")} className="flex text-gray-500 hover:text-gray-300 px-2" title="dismiss">
            <Icon name="x" className="w-5 h-5 md:w-4 md:h-4" />
          </button>
        </div>
      ) : null}
      <div className="flex-1 min-h-0">
        {view === "archive" ? (
          <Archive semesters={semesters} onUpdate={updateCourse} onBack={setActiveCourses} />
        ) : (
          <Calendar
            assignments={shownItems}
            courses={courses}
            viewDate={viewDate}
            onViewDateChange={setViewDate}
            onAdd={createAssignment}
            onUpdate={updateAssignment}
            onDelete={deleteAssignment}
            onAddCourse={addCourse}
            onUpdateCourse={updateCourse}
            onClearCourses={clearCourses}
            onViewArchive={() => setView("archive")}
            onSignOut={signOut}
          />
        )}
      </div>
    </div>
  );
}
