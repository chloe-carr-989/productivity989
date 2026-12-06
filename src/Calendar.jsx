import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { PRESETS, PRESET_PREVIEW, PRESET_PREVIEW_DAYS, colorStyles, nextColor, presetHex, sortRainbow } from "./colors";
import { createTaskId, cycleTaskState, taskState } from "./tasks";

const STATUSES = ["not started", "just started", "almost done", "done"];
const LENGTHS = ["short", "medium", "long"];

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const DRAFT_ID = "__draft_new_assignment__";
// How far (px) outside an assignment chip a click still selects it
const CHIP_MISCLICK_PX = 6;
const MENU_W = 160; // w-40

// Mobile sizes first, desktop (md:) after: touch targets need the extra room
const INPUT_CLS =
  "w-full text-base md:text-xs border border-gray-200 dark:border-gray-700 rounded px-2 py-2 md:py-1.5 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-600";
const BTN_ICON =
  "w-9 h-9 md:w-6 md:h-6 flex items-center justify-center rounded ring-1 ring-gray-300 dark:ring-gray-600 text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-gray-100 hover:ring-gray-500 dark:hover:ring-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors text-lg md:text-base leading-none";
const BTN_SMALL =
  "text-sm md:text-xs px-2.5 py-1.5 md:px-1.5 md:py-0.5 rounded border border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors flex-shrink-0";
const BTN_DONE_OFF =
  "text-sm md:text-xs px-2.5 py-1.5 md:px-1.5 md:py-0.5 rounded border border-gray-200 dark:border-gray-700 text-gray-400 dark:text-gray-500 bg-gray-100 dark:bg-gray-800/60 flex-shrink-0";
const DRAG_CLS = "text-gray-300 dark:text-gray-600 text-base md:text-xs flex-shrink-0 cursor-grab active:cursor-grabbing select-none";
const ROW_CLS = "flex items-center gap-2 md:gap-1.5 group min-w-0 py-0.5 md:py-0";
const DEL_BTN = "text-gray-400 dark:text-gray-600 hover:text-red-400 dark:hover:text-red-400 text-lg md:text-xs px-1 md:px-0 flex-shrink-0 md:[@media(hover:hover)_and_(pointer:fine)]:opacity-0 md:group-hover:opacity-100 leading-none";
const MENU_ITEM = "w-full px-3 py-2.5 md:py-1.5 text-left text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800";

// The selected semester's courses, rainbow-sorted, and a name -> color-styles lookup
const CourseCtx = createContext({ courses: [], colorOf: () => colorStyles(-1) });

function useIsDesktop() {
  const query = "(min-width: 768px)";
  const [desktop, setDesktop] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const onChange = () => setDesktop(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return desktop;
}

function getNextStatus(status) {
  const i = STATUSES.indexOf(status);
  if (i === -1 || i >= STATUSES.length - 1) return null;
  return STATUSES[i + 1];
}

function isoDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function normalizeDue(a) {
  const s = a.due_date || "";
  if (!s) return null;
  const t = new Date(`${String(s).slice(0, 10)}T00:00:00`).getTime();
  return Number.isFinite(t) ? t : null;
}

// 28 days starting from the given Sunday
function getMonthGrid(gridStart) {
  const days = [];
  const cur = new Date(gridStart);
  for (let i = 0; i < 28; i++) {
    days.push(new Date(cur));
    cur.setDate(cur.getDate() + 1);
  }
  return days;
}

export function getWeekStart(date) {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  start.setDate(start.getDate() - start.getDay());
  return start;
}

// "14:30" → "2:30pm", "09:00" → "9am"
function fmtTime(t) {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  const ampm = h >= 12 ? "pm" : "am";
  const h12 = h % 12 || 12;
  return m === 0 ? `${h12}${ampm}` : `${h12}:${String(m).padStart(2, "0")}${ampm}`;
}

function isEditableTarget(target) {
  if (!(target instanceof Element)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.closest("[contenteditable=\"true\"]");
}

function useDrag(list, onReorder) {
  const [dragIdx, setDragIdx] = useState(null);
  const overIdx = useRef(null);
  const reset = () => { setDragIdx(null); overIdx.current = null; };
  return {
    dragIdx,
    getProps: (i) => ({
      draggable: true,
      onDragStart: () => setDragIdx(i),
      onDragOver: (e) => { e.preventDefault(); overIdx.current = i; },
      onDrop: () => {
        if (dragIdx !== null && overIdx.current !== null && dragIdx !== overIdx.current) {
          const reordered = [...list];
          const [moved] = reordered.splice(dragIdx, 1);
          reordered.splice(overIdx.current, 0, moved);
          onReorder(reordered);
        }
        reset();
      },
      onDragEnd: reset,
    }),
  };
}

// Native checkbox with the indeterminate dash standing in for "partial"
function TaskCheckbox({ task, onCycle }) {
  const ref = useRef(null);
  const state = taskState(task);
  // Runs every render: the browser clears `indeterminate` on click regardless of React state
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = state === "partial";
  });
  return (
    <input
      ref={ref}
      type="checkbox"
      checked={state === "done"}
      onChange={onCycle}
      title={state}
      className="w-5 h-5 md:w-3 md:h-3 flex-shrink-0 accent-gray-600 dark:accent-gray-400 cursor-pointer"
    />
  );
}

// Flat task list. In edit mode: drag to reorder, double-click to rename, × to delete.
function TaskList({ tasks, editing, onChange }) {
  const drag = useDrag(tasks, onChange);
  const [renamingId, setRenamingId] = useState(null);
  const [nameDraft, setNameDraft] = useState("");

  const commitRename = () => {
    const text = nameDraft.trim();
    if (text) onChange(tasks.map((t) => (t.id === renamingId ? { ...t, text } : t)));
    setRenamingId(null);
  };

  return (
    <div className="space-y-1 pt-1">
      {tasks.map((t, i) => (
        <div
          key={t.id}
          className={`${ROW_CLS} ${drag.dragIdx === i ? "opacity-40" : ""}`}
          {...(editing && renamingId !== t.id ? drag.getProps(i) : {})}
        >
          {editing && <span className={DRAG_CLS}>⠿</span>}
          <TaskCheckbox task={t} onCycle={() => onChange(tasks.map((x) => (x.id === t.id ? cycleTaskState(x) : x)))} />
          {renamingId === t.id ? (
            <input
              autoFocus
              className="text-base md:text-xs flex-1 min-w-0 border border-gray-300 dark:border-gray-600 rounded px-1 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              onBlur={commitRename}
              onKeyDown={(e) => {
                if (e.key === "Enter") { e.preventDefault(); commitRename(); }
                if (e.key === "Escape") setRenamingId(null);
              }}
            />
          ) : (
            <span
              className={`text-sm md:text-xs flex-1 min-w-0 ${t.done ? "line-through text-gray-400 dark:text-gray-600" : "text-gray-700 dark:text-gray-300"} ${editing ? "cursor-text" : ""}`}
              onDoubleClick={editing ? () => { setNameDraft(t.text); setRenamingId(t.id); } : undefined}
            >
              {t.text}
            </span>
          )}
          {editing && renamingId !== t.id && (
            <button type="button" onClick={() => onChange(tasks.filter((x) => x.id !== t.id))} className={DEL_BTN}>×</button>
          )}
        </div>
      ))}
    </div>
  );
}

function StarIcon() {
  return <span className="inline-flex items-center justify-center text-[10px] leading-none text-white flex-shrink-0 w-2 h-2">★</span>;
}

function ClassHeading({ name, children }) {
  const colors = useContext(CourseCtx).colorOf(name);
  return (
    <div className="flex items-center gap-1.5">
      <span className="inline-block w-2 h-2 rounded-full flex-shrink-0" style={{ background: colors.dot }} />
      <span className="text-sm font-medium flex-1 min-w-0" style={{ color: colors.label }}>{name || "no course"}</span>
      {children}
    </div>
  );
}

function PlaceholderPanel() {
  return (
    <div className="flex-1 flex items-center justify-center">
      <p className="text-xs text-gray-400 dark:text-gray-500 text-center px-4 leading-relaxed">
        click an event<br />to see details
      </p>
    </div>
  );
}

const AUTOSAVE_MS = 300;
const EDITABLE_FIELDS = ["title", "class", "status", "length", "due_date", "due_time", "notes"];

function pickEditable(obj) {
  return Object.fromEntries(EDITABLE_FIELDS.map((k) => [k, obj[k] ?? ""]));
}

// Saves `values` to assignment `id` AUTOSAVE_MS after the last change, and flushes a pending
// save on unmount. Nothing is sent until `markDirty` has been called.
function useAutosave(id, values, onUpdate) {
  const dirtyRef = useRef(false);
  const latestRef = useRef({ id, values, onUpdate });
  latestRef.current = { id, values, onUpdate };

  const flush = () => {
    const { id: currentId, values: currentValues, onUpdate: update } = latestRef.current;
    if (!dirtyRef.current || currentId == null || !currentValues.title.trim()) return;
    dirtyRef.current = false;
    update(currentId, { ...currentValues, title: currentValues.title.trim() });
  };

  useEffect(() => {
    if (!dirtyRef.current) return undefined;
    const timer = setTimeout(flush, AUTOSAVE_MS);
    return () => clearTimeout(timer);
  }, [id, values]);

  useEffect(() => () => flush(), []);

  return {
    markDirty: () => { dirtyRef.current = true; },
    cancel: () => { dirtyRef.current = false; },
    flush,
  };
}

function AssignmentFields({ values, set }) {
  const names = useContext(CourseCtx).courses.map((c) => c.name);
  return (
    <>
      <select className={INPUT_CLS} value={values.class} onChange={set("class")}>
        {!names.includes(values.class) && <option value={values.class}>{values.class || "add a course first"}</option>}
        {names.map((c) => <option key={c} value={c}>{c}</option>)}
      </select>
      <input type="date" className={INPUT_CLS} value={(values.due_date || "").slice(0, 10)} onChange={set("due_date")} />
      <input type="time" className={INPUT_CLS} value={values.due_time || ""} onChange={set("due_time")} />
      <select className={INPUT_CLS} value={values.status} onChange={set("status")}>
        {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
      </select>
      <select className={INPUT_CLS} value={values.length} onChange={set("length")}>
        {LENGTHS.map((l) => <option key={l} value={l}>{l}</option>)}
      </select>
      <input className={INPUT_CLS} placeholder="notes (optional)" value={values.notes || ""} onChange={set("notes")} />
    </>
  );
}

function AddPanel({ onAdd, onUpdate, onDelete, onClose, initialDueDate = "", initialClass, onDraftChange }) {
  const [form, setForm] = useState({
    title: "", class: initialClass || "", status: "not started", length: "long",
    due_date: initialDueDate, due_time: "", notes: "",
  });
  // The assignment is created as soon as it has a title; later edits autosave to it
  const [createdId, setCreatedId] = useState(null);
  // Set once and never reset on success, so no render (even one with stale state) can create a second copy
  const createStartedRef = useRef(false);
  const autosave = useAutosave(createdId, form, onUpdate);

  // Closing with the title cleared (or via discard) removes the assignment that was already created
  const closedRef = useRef(false);
  const discardedRef = useRef(false);
  const latestRef = useRef({ createdId, form, onUpdate, onDelete });
  latestRef.current = { createdId, form, onUpdate, onDelete };
  useEffect(() => {
    closedRef.current = false;
    return () => {
      closedRef.current = true;
      const { createdId: id, form: f, onDelete: del } = latestRef.current;
      if (id != null && (discardedRef.current || !f.title.trim())) del(id);
    };
  }, []);

  useEffect(() => {
    if (createStartedRef.current || !form.title.trim() || !form.class) return;
    createStartedRef.current = true;
    const sent = { ...form, title: form.title.trim() };
    Promise.resolve(onAdd(sent))
      .then((created) => {
        if (created?.id == null) { createStartedRef.current = false; return; }
        const { form: latest, onUpdate: update, onDelete: del } = latestRef.current;
        const changed = JSON.stringify(pickEditable(latest)) !== JSON.stringify(pickEditable(sent));
        setCreatedId(created.id);
        if (closedRef.current) {
          // Panel closed before the create finished
          if (discardedRef.current || !latest.title.trim()) del(created.id);
          else if (changed) update(created.id, { ...latest, title: latest.title.trim() });
          return;
        }
        if (changed) autosave.markDirty(); // pick up anything typed while the create was in flight
      })
      .catch((err) => {
        console.error(err);
        createStartedRef.current = false; // allow a retry on the next edit
      });
  }, [form]);

  useEffect(() => {
    onDraftChange?.(createdId != null ? { ...form, id: createdId } : form);
  }, [form, createdId, onDraftChange]);

  useEffect(() => () => onDraftChange?.(null), [onDraftChange]);

  const set = (key) => (e) => {
    // Before the create lands, changes are caught by comparing against what was sent
    if (createdId != null) autosave.markDirty();
    setForm((p) => ({ ...p, [key]: e.target.value }));
  };

  const handleDiscard = () => {
    discardedRef.current = true;
    autosave.cancel();
    onClose();
  };

  return (
    <form
      onSubmit={(e) => { e.preventDefault(); onClose(); }}
      onMouseDown={(e) => e.stopPropagation()}
      className="p-3 flex flex-col gap-2 flex-1 overflow-y-auto"
    >
      <ClassHeading name={form.class}>
        <button type="button" onClick={onClose} className={BTN_ICON + " text-sm flex-shrink-0"} title="close"><span className="-translate-y-px inline-block">×</span></button>
      </ClassHeading>
      <input className={INPUT_CLS} placeholder="title" value={form.title} onChange={set("title")} autoFocus />
      <AssignmentFields values={form} set={set} />
      <div className="flex justify-end gap-1.5 mt-auto pt-2">
        <button type="button" onClick={handleDiscard}
          className="text-sm md:text-xs px-3 py-1.5 md:px-2 md:py-1 rounded border border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-600 dark:text-gray-400">
          discard
        </button>
        <button type="submit"
          className="text-sm md:text-xs px-3 py-1.5 md:px-2 md:py-1 rounded bg-gray-800 dark:bg-gray-800 text-white dark:text-gray-100 hover:bg-gray-700 dark:hover:bg-gray-700">
          done
        </button>
      </div>
    </form>
  );
}

function DetailPanel({ a, onUpdate, onDelete, onClose, onDraftChange }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(a);
  const [addingTask, setAddingTask] = useState(false);
  const [newTaskText, setNewTaskText] = useState("");
  const [taskEditing, setTaskEditing] = useState(false);
  const newTaskInputRef = useRef(null);
  const skipTaskBlurRef = useRef(false);

  useEffect(() => {
    if (!editing) setDraft(a);
  }, [a, editing]);

  useEffect(() => {
    onDraftChange?.(editing ? draft : null);
  }, [draft, editing, onDraftChange]);

  useEffect(() => () => onDraftChange?.(null), [onDraftChange]);

  // Edits autosave; only the form fields are sent so stale tasks in the draft can't overwrite newer ones
  const editableDraft = useMemo(() => pickEditable(draft), [draft]);
  const autosave = useAutosave(a.id, editableDraft, onUpdate);
  const set = (key) => (e) => {
    autosave.markDirty();
    setDraft((p) => ({ ...p, [key]: e.target.value }));
  };

  const tasks = a.subtasks || [];
  const setTasks = (subtasks) => onUpdate(a.id, { subtasks });

  const handleSave = () => {
    autosave.flush();
    onDraftChange?.(null);
    setEditing(false);
  };
  const handleDelete = () => {
    autosave.cancel();
    onDraftChange?.(null);
    onDelete(a.id);
    onClose();
  };

  const commitNewTask = ({ keepOpen = false } = {}) => {
    if (skipTaskBlurRef.current && !keepOpen) { skipTaskBlurRef.current = false; return; }
    const text = newTaskText.trim();
    setAddingTask(keepOpen);
    setNewTaskText("");
    if (!text) return;
    setTasks([...tasks, { id: createTaskId(), text, done: false, partial: false }]);
    if (keepOpen) {
      // Adding the first task re-renders the list above; ignore the blur that may cause
      skipTaskBlurRef.current = true;
      requestAnimationFrame(() => {
        skipTaskBlurRef.current = false;
        newTaskInputRef.current?.focus();
      });
    }
  };

  if (editing) {
    return (
      <form
        className="p-3 flex flex-col gap-2 flex-1 overflow-y-auto"
        onMouseDown={(e) => e.stopPropagation()}
        onSubmit={(e) => { e.preventDefault(); handleSave(); }}
      >
        <ClassHeading name={draft.class} />
        <div className="flex items-start justify-between gap-1.5 pt-2">
          <button type="button" onClick={handleDelete}
            className="text-sm md:text-xs px-2.5 py-1.5 md:px-1.5 md:py-0.5 rounded border border-red-200 dark:border-red-800 text-red-500 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 flex-shrink-0">
            delete
          </button>
          <div className="flex items-start gap-1.5">
            <button
              type="button"
              onClick={() => {
                autosave.markDirty();
                setDraft((p) => ({ ...p, status: p.status === "done" ? "not started" : "done" }));
              }}
              className={draft.status === "done" ? BTN_DONE_OFF : BTN_SMALL}
            >
              done
            </button>
            <button type="submit" className={BTN_SMALL}>save</button>
          </div>
        </div>
        <input className={INPUT_CLS} value={draft.title} onChange={set("title")} placeholder="title" autoFocus />
        <AssignmentFields values={draft} set={set} />
      </form>
    );
  }

  const isDone = a.status === "done";
  return (
    <div className="p-3 space-y-3 flex-1 overflow-y-auto">
      <ClassHeading name={a.class}>
        <button type="button" onClick={onClose} className={BTN_ICON + " text-sm flex-shrink-0"} title="close"><span className="-translate-y-px inline-block">×</span></button>
      </ClassHeading>
      <div className="flex items-start gap-1.5">
        <div className="text-sm font-medium text-gray-900 dark:text-gray-100 leading-snug flex-1 min-w-0">
          {a.title || "(untitled)"}
        </div>
        <button type="button" disabled={isDone} onClick={isDone ? undefined : () => onUpdate(a.id, { status: "done" })}
          className={isDone ? BTN_DONE_OFF + " opacity-70 cursor-default" : BTN_SMALL}>
          done
        </button>
        <button type="button" onClick={() => setEditing(true)} className={BTN_SMALL}>edit</button>
      </div>
      <div className="space-y-1.5">
        {[
          ["due", a.due_date || "—"],
          a.due_time ? ["time", fmtTime(a.due_time)] : null,
          ["status", a.status],
          ["length", a.length],
        ].filter(Boolean).map(([label, value]) => (
          <div key={label} className="flex items-center justify-between">
            <span className="text-sm text-gray-400 dark:text-gray-500">{label}</span>
            <span className="text-sm text-gray-700 dark:text-gray-300">{value}</span>
          </div>
        ))}
      </div>
      {a.notes ? (
        <div>
          <div className="text-sm text-gray-400 dark:text-gray-500 mb-1">notes</div>
          <div className="text-sm text-gray-600 dark:text-gray-400 whitespace-pre-wrap leading-relaxed">{a.notes}</div>
        </div>
      ) : null}
      <div>
        <div className="flex items-center justify-between gap-2 mb-1">
          <div className="text-sm text-gray-400 dark:text-gray-500">tasks</div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => { setAddingTask(true); setNewTaskText(""); }}
              className="h-8 w-8 md:h-5 md:w-5 flex items-center justify-center rounded border border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800"
              title="add task"
            >
              +
            </button>
            {tasks.length > 0 && (
              <button
                type="button"
                onMouseDown={() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); }}
                onClick={() => setTaskEditing((v) => !v)}
                className={BTN_SMALL}
              >
                {taskEditing ? "save" : "edit"}
              </button>
            )}
          </div>
        </div>
        <TaskList tasks={tasks} editing={taskEditing} onChange={setTasks} />
        {addingTask ? (
          <div className="mt-2">
            <input
              ref={newTaskInputRef}
              autoFocus
              className={INPUT_CLS}
              value={newTaskText}
              onChange={(e) => setNewTaskText(e.target.value)}
              onBlur={() => commitNewTask()}
              onKeyDown={(e) => {
                if (e.key === "Enter") { e.preventDefault(); commitNewTask({ keepOpen: true }); }
                if (e.key === "Escape") { setAddingTask(false); setNewTaskText(""); }
              }}
              placeholder="task"
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}

function ResetIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 md:w-3.5 md:h-3.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M3 12a9 9 0 1 0 2.6-6.4" />
      <path d="M3 4v5h5" />
    </svg>
  );
}

function KebabIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5 md:w-4 md:h-4" fill="currentColor" aria-hidden>
      <circle cx="12" cy="5" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="12" cy="19" r="1.8" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 16 16" className="w-5 h-5 md:w-4 md:h-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M3.5 8.5l3 3 6-7" />
    </svg>
  );
}

function ConfirmDialog({ title, subtitle, confirmLabel, onCancel, onConfirm }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onCancel(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onCancel]);
  return (
    <div className="fixed inset-0 z-[200] bg-black/60 flex items-center justify-center p-4" onMouseDown={onCancel}>
      <div className="w-full max-w-sm rounded-lg border border-gray-700 bg-gray-900 shadow-xl p-4" onMouseDown={(e) => e.stopPropagation()}>
        <h2 className="text-base font-medium text-gray-100">{title}</h2>
        <p className="text-sm text-gray-400 mt-1">{subtitle}</p>
        <div className="flex justify-end gap-2 mt-4">
          <button type="button" onClick={onCancel}
            className="text-sm px-4 py-2 md:px-3 md:py-1.5 rounded border border-gray-700 text-gray-300 hover:bg-gray-800">
            Cancel
          </button>
          <button type="button" onClick={onConfirm} autoFocus
            className="text-sm px-4 py-2 md:px-3 md:py-1.5 rounded bg-red-600 hover:bg-red-500 text-white">
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

// Course list with its ⋮ menu. In edit mode, click a name to retype it or a dot to pick a preset.
function Legend({ courses, onAdd, onUpdate, onClear, onArchive, onSignOut, popUp }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(null); // { name, color } for the row being added
  const [renamingId, setRenamingId] = useState(null);
  const [nameDraft, setNameDraft] = useState("");
  const [pickerId, setPickerId] = useState(null); // course id, or "draft"
  const [confirmClear, setConfirmClear] = useState(false);
  const rootRef = useRef(null);

  const stopEditing = () => {
    // Blurring first saves a rename in progress
    if (rootRef.current?.contains(document.activeElement)) document.activeElement.blur();
    setEditing(false);
    setRenamingId(null);
    setPickerId(null);
  };

  // Clicks outside close the menu and the preset picker; clicks outside the course list end edit mode.
  // Capture phase, because the sidebar stops mousedown from bubbling; pointerdown, because iOS skips mousedown on plain elements.
  useEffect(() => {
    if (!menuOpen && pickerId == null && !editing) return undefined;
    const onDown = (e) => {
      const el = e.target instanceof Element ? e.target : null;
      if (el?.closest("[data-legend-pop]")) return;
      setMenuOpen(false);
      setPickerId(null);
      if (editing && !rootRef.current?.contains(el)) stopEditing();
    };
    document.addEventListener("pointerdown", onDown, true);
    return () => document.removeEventListener("pointerdown", onDown, true);
  }); // re-subscribes each render so stopEditing sees current state

  const nameTaken = (name, exceptId) =>
    courses.some((c) => c.id !== exceptId && c.name.toLowerCase() === name.toLowerCase());

  const commitDraft = () => {
    const name = (draft?.name || "").trim();
    if (name && !nameTaken(name)) onAdd({ name, color: draft.color });
    setDraft(null);
    setPickerId(null);
  };

  const commitRename = () => {
    const course = courses.find((c) => c.id === renamingId);
    const name = nameDraft.trim();
    if (course && name && name !== course.name && !nameTaken(name, course.id)) onUpdate(course.id, { name });
    setRenamingId(null);
  };

  const pickColor = (color) => {
    if (pickerId === "draft") setDraft((d) => (d ? { ...d, color } : d));
    else onUpdate(pickerId, { color });
    setPickerId(null);
  };

  const rows = sortRainbow(draft ? [...courses, { id: "draft", name: draft.name, color: draft.color }] : courses);
  const menuItem = (label, fn, extra = "") => (
    <button type="button" className={`${MENU_ITEM} ${extra}`} onClick={() => { setMenuOpen(false); fn(); }}>{label}</button>
  );
  // Fixed height so swapping the name for an input doesn't move anything
  const inputCls = "flex-1 min-w-0 h-7 md:h-5 text-base md:text-sm leading-none border border-gray-600 rounded px-1.5 py-0 bg-gray-800 text-gray-100";

  return (
    <div ref={rootRef} className="relative pr-10 md:pr-7">
      {rows.length === 0 ? (
        <p className="text-sm text-gray-500 py-1.5 md:py-0">no courses</p>
      ) : (
        <div className="flex flex-wrap md:flex-col gap-x-4 gap-y-1 md:gap-y-1.5">
          {rows.map((c) => {
            const isDraft = c.id === "draft";
            const renaming = isDraft || renamingId === c.id;
            const canEdit = editing || isDraft;
            return (
              <div key={c.id} className="relative flex items-center gap-2 md:gap-1.5 min-w-0 h-8 md:h-5">
                <button
                  type="button"
                  disabled={!canEdit}
                  data-legend-pop
                  onMouseDown={(e) => { if (isDraft) e.preventDefault(); }} // keep the new row's input focused
                  onClick={() => setPickerId((p) => (p === c.id ? null : c.id))}
                  className={`flex-shrink-0 w-6 h-6 md:w-4 md:h-4 rounded-full flex items-center justify-center ring-1 ${canEdit ? "ring-gray-600 hover:ring-gray-400" : "ring-transparent cursor-default"}`}
                  title={canEdit ? "change color" : undefined}
                >
                  <span className="inline-block w-2 h-2 rounded-full" style={{ background: presetHex(c.color) }} />
                </button>
                {renaming ? (
                  <input
                    autoFocus
                    className={inputCls}
                    placeholder="course name"
                    value={isDraft ? draft.name : nameDraft}
                    onChange={(e) => (isDraft ? setDraft((d) => ({ ...d, name: e.target.value })) : setNameDraft(e.target.value))}
                    onBlur={() => {
                      // Picking a color for the new row moves focus to the picker; keep the row open
                      if (isDraft && pickerId === "draft") return;
                      if (isDraft) commitDraft(); else commitRename();
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") { e.preventDefault(); if (isDraft) commitDraft(); else commitRename(); }
                      if (e.key === "Escape") { if (isDraft) setDraft(null); else setRenamingId(null); }
                    }}
                  />
                ) : (
                  <span
                    className={`flex-1 min-w-0 text-sm text-gray-500 dark:text-gray-400 truncate ${editing ? "cursor-text underline decoration-dotted decoration-gray-600 underline-offset-4 hover:text-gray-200" : ""}`}
                    onClick={editing ? () => { setNameDraft(c.name); setRenamingId(c.id); } : undefined}
                  >
                    {c.name}
                  </span>
                )}
                {editing && !isDraft && (
                  <button
                    type="button"
                    onClick={() => { if (renamingId === c.id) setRenamingId(null); onUpdate(c.id, { active: false }); }}
                    className="flex-shrink-0 w-8 h-8 md:w-5 md:h-5 -mr-1 flex items-center justify-center rounded text-gray-500 hover:text-gray-100 hover:bg-gray-800"
                    title="hide from calendar (stays in all courses)"
                  >
                    ×
                  </button>
                )}
                {pickerId === c.id && (
                  <div
                    data-legend-pop
                    className={`absolute z-[110] left-0 ${popUp ? "bottom-full mb-1" : "top-full mt-1"} w-44 max-h-72 overflow-y-auto rounded-md border border-gray-700 bg-gray-900 shadow-lg py-1`}
                  >
                    {PRESETS.map((p, i) => (
                      <button
                        key={p.name}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()} // keep a new row's input focused
                        onClick={() => pickColor(i)}
                        className={`${MENU_ITEM} flex items-center gap-2 ${i === c.color ? "bg-gray-800" : ""}`}
                      >
                        <span className="inline-block w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: p.hex }} />
                        {p.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ⋮ (✓ while editing) sits in the first row's line (last row's on phones), so it takes no vertical space */}
      <button
        type="button"
        data-legend-pop
        onClick={() => (editing ? stopEditing() : setMenuOpen((v) => !v))}
        className={`absolute right-0 bottom-0 md:bottom-auto md:top-0 w-9 h-9 md:w-6 md:h-6 -mb-0.5 md:mb-0 md:-mt-1 flex items-center justify-center rounded hover:text-gray-100 hover:bg-gray-800 ${menuOpen ? "text-gray-100 bg-gray-800" : "text-gray-400"}`}
        title={editing ? "done editing" : "courses"}
      >
        {editing ? <CheckIcon /> : <KebabIcon />}
      </button>
      {menuOpen && (
        <div
          data-legend-pop
          className={`absolute z-[110] right-0 ${popUp ? "bottom-9 mb-1" : "top-6 mt-1"} w-44 rounded-md border border-gray-700 bg-gray-900 shadow-lg py-1`}
        >
          {menuItem("add course", () => {
            setRenamingId(null);
            setDraft({ name: "", color: nextColor(courses) });
          })}
          {menuItem("edit courses", () => { setEditing(true); setRenamingId(null); })}
          {menuItem("clear courses", () => setConfirmClear(true))}
          {menuItem("view all courses", onArchive)}
          <div className="my-1 border-t border-gray-800" />
          {menuItem("sign out", onSignOut, "text-gray-400")}
        </div>
      )}

      {confirmClear && (
        <ConfirmDialog
          title="Are you sure you want to clear all courses?"
          subtitle="They'll stay in all courses, with their assignments."
          confirmLabel="Clear"
          onCancel={() => setConfirmClear(false)}
          onConfirm={() => { setConfirmClear(false); setEditing(false); onClear(); }}
        />
      )}
    </div>
  );
}

// Fake events showing each color preset (see PRESET_PREVIEW in colors.js)
const PREVIEW_ITEMS = PRESET_PREVIEW
  ? PRESETS.map((p, i) => ({
      id: `preview-${i}`, preview: true, color: i, title: p.name, class: "",
      status: "not started", length: "long", due_date: PRESET_PREVIEW_DAYS[Math.floor(i / 5)],
    }))
  : [];

export default function Calendar({
  assignments, courses, viewDate, onViewDateChange, onAdd, onUpdate, onDelete,
  onAddCourse, onUpdateCourse, onClearCourses, onViewArchive, onSignOut,
}) {
  const today = new Date();
  const isDesktop = useIsDesktop();
  // { date, cls, seq } while the new-assignment panel is open; seq remounts it for each new add
  const [adding, setAdding] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [contextMenu, setContextMenu] = useState(null); // { x, y, date, assignment, flipSub, subUp, subOpen }
  const [draftAssignment, setDraftAssignment] = useState(null);
  const rootRef = useRef(null);
  const panelRef = useRef(null);
  const menuRef = useRef(null);
  const moveHistoryRef = useRef([]);
  const addSeqRef = useRef(0);

  const courseCtx = useMemo(() => {
    const byName = new Map(courses.map((c) => [c.name, c.color]));
    return { courses, colorOf: (name) => colorStyles(byName.has(name) ? byName.get(name) : -1) };
  }, [courses]);
  const colorsFor = (a) => (a.preview ? colorStyles(a.color) : courseCtx.colorOf(a.class));
  const submenuH = Math.max(1, courses.length) * (isDesktop ? 32 : 44) + 8;

  // Drag state — only the selected assignment can be dragged
  const dragRef = useRef(null); // { assignment, startX, startY, started }
  const dropTargetRef = useRef(null);
  const justDraggedRef = useRef(false);
  const [dragAssignmentId, setDragAssignmentId] = useState(null);
  const [dropTarget, setDropTarget] = useState(null); // ISO date of hovered cell

  const clearDragState = () => {
    dragRef.current = null;
    dropTargetRef.current = null;
    justDraggedRef.current = false;
    setDragAssignmentId(null);
    setDropTarget(null);
  };

  const moveAssignment = (assignment, dueDate, { recordHistory = true } = {}) => {
    if (!assignment || !dueDate) return;
    const from = (assignment.due_date || "").slice(0, 10);
    if (from === dueDate) return;
    if (recordHistory) moveHistoryRef.current.push({ id: assignment.id, from, to: dueDate });
    setDraftAssignment(null);
    onUpdate(assignment.id, { due_date: dueDate });
  };

  const openContextMenu = (e, { date = null, assignment = null } = {}) => {
    e.preventDefault();
    // Without this the document listener the open menu adds catches this same event and closes it
    e.stopPropagation();
    clearDragState();
    const rect = rootRef.current?.getBoundingClientRect();
    setContextMenu({
      x: Math.max(8, rect ? e.clientX - rect.left : e.clientX),
      y: Math.max(8, rect ? e.clientY - rect.top : e.clientY),
      date,
      assignment: assignment?.preview ? null : assignment,
      flipSub: false,
      subUp: false,
      subOpen: false,
    });
  };

  // Keep the menu inside the calendar; open the class submenu leftward if it would overflow
  useLayoutEffect(() => {
    if (!contextMenu || !rootRef.current || !menuRef.current) return;
    const rootRect = rootRef.current.getBoundingClientRect();
    const menuRect = menuRef.current.getBoundingClientRect();
    const x = Math.min(Math.max(8, contextMenu.x), Math.max(8, rootRect.width - menuRect.width - 8));
    const y = Math.min(Math.max(8, contextMenu.y), Math.max(8, rootRect.height - menuRect.height - 8));
    const flipSub = x + menuRect.width + MENU_W > rootRect.width;
    const subUp = y + menuRect.height + submenuH > rootRect.height;
    if (x !== contextMenu.x || y !== contextMenu.y || flipSub !== contextMenu.flipSub || subUp !== contextMenu.subUp) {
      setContextMenu((prev) => (prev ? { ...prev, x, y, flipSub, subUp } : prev));
    }
  }, [contextMenu]);

  useEffect(() => {
    if (!contextMenu) return undefined;
    const closeMenu = () => setContextMenu(null);
    document.addEventListener("click", closeMenu);
    document.addEventListener("contextmenu", closeMenu);
    window.addEventListener("blur", closeMenu);
    return () => {
      document.removeEventListener("click", closeMenu);
      document.removeEventListener("contextmenu", closeMenu);
      window.removeEventListener("blur", closeMenu);
    };
  }, [contextMenu]);

  // Ctrl+Z undoes the last drag-to-reschedule
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.key.toLowerCase() !== "z") return;
      if (isEditableTarget(e.target)) return;
      const lastMove = moveHistoryRef.current.pop();
      if (!lastMove) return;
      const assignment = assignments.find((item) => item.id === lastMove.id);
      if (!assignment) return;
      e.preventDefault();
      moveAssignment(assignment, lastMove.from, { recordHistory: false });
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [assignments]);

  useEffect(() => {
    const handleMouseMove = (e) => {
      const d = dragRef.current;
      if (!d) return;
      if (!d.started) {
        if (Math.hypot(e.clientX - d.startX, e.clientY - d.startY) <= 5) return;
        d.started = true;
        setDragAssignmentId(d.assignment.id);
      }
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const target = el?.closest("[data-day]")?.dataset.day ?? null;
      dropTargetRef.current = target;
      setDropTarget(target);
    };

    const handleMouseUp = () => {
      const d = dragRef.current;
      if (!d) return;
      if (d.started) {
        // Swallow only the click that ends this drag; a drop on another cell fires no click to reset it
        justDraggedRef.current = true;
        setTimeout(() => { justDraggedRef.current = false; }, 0);
        const target = dropTargetRef.current;
        if (target && target !== (d.assignment.due_date || "").slice(0, 10)) moveAssignment(d.assignment, target);
      }
      dragRef.current = null;
      dropTargetRef.current = null;
      setDragAssignmentId(null);
      setDropTarget(null);
    };

    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleMouseUp);
    return () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
    };
  }, [onUpdate, assignments]);

  const openAdd = (date, cls) => {
    clearDragState();
    setDraftAssignment(null);
    setContextMenu(null);
    addSeqRef.current += 1;
    setAdding({ date: date || "", cls: cls || courses[0]?.name || "", seq: addSeqRef.current });
    setSelectedId(null);
  };

  const closePanel = () => {
    clearDragState();
    setDraftAssignment(null);
    setContextMenu(null);
    setAdding(null);
    setSelectedId(null);
  };

  // An untitled new-assignment draft is discarded when clicking anywhere except the panel.
  // Date cells are skipped here and handle it in their own onClick, so that click doesn't also add.
  const draftIsEmpty = adding != null && !(draftAssignment?.title || "").trim();
  useEffect(() => {
    if (!draftIsEmpty) return undefined;
    const handleMouseDown = (e) => {
      if (panelRef.current?.contains(e.target) || menuRef.current?.contains(e.target)) return;
      if (e.target instanceof Element && e.target.closest("[data-day]")) return;
      closePanel();
    };
    document.addEventListener("mousedown", handleMouseDown, true);
    return () => document.removeEventListener("mousedown", handleMouseDown, true);
  }, [draftIsEmpty]);

  const selectEvent = (a) => {
    if (a.preview) return;
    clearDragState();
    setDraftAssignment(null);
    if (selectedId === a.id) { setSelectedId(null); return; }
    setSelectedId(a.id);
    setAdding(null);
  };

  const shiftWeek = (delta) => onViewDateChange((d) => {
    const n = new Date(d);
    n.setDate(n.getDate() + 7 * delta);
    return n;
  });

  const days = useMemo(() => getMonthGrid(viewDate), [viewDate]);
  // Midpoint = month with the most days shown, so the header can't drift from the grid
  const focusDate = days[14];

  const renderedAssignments = useMemo(() => {
    let list = assignments;
    if (draftAssignment) {
      list = draftAssignment.id && assignments.some((a) => a.id === draftAssignment.id)
        ? assignments.map((a) => (a.id === draftAssignment.id ? { ...a, ...draftAssignment } : a))
        : [{ ...draftAssignment }, ...assignments];
    }
    return PREVIEW_ITEMS.length ? [...list, ...PREVIEW_ITEMS] : list;
  }, [assignments, draftAssignment]);

  const byDay = useMemo(() => {
    const map = new Map();
    for (const d of days) map.set(isoDate(d), []);
    for (const a of renderedAssignments) {
      const t = normalizeDue(a);
      if (t === null) continue;
      const key = isoDate(new Date(t));
      if (map.has(key)) map.get(key).push(a);
    }
    // Order each day: not started → just started → almost done → done
    const rank = (a) => Math.max(0, STATUSES.indexOf(a.status));
    for (const list of map.values()) list.sort((x, y) => rank(x) - rank(y));
    return map;
  }, [renderedAssignments, days]);

  const selectedAssignment = useMemo(
    () => (selectedId != null ? assignments.find((a) => a.id === selectedId) ?? null : null),
    [selectedId, assignments]
  );

  // Stable so the panels' draft effects don't re-fire on every render
  const handleAddDraftChange = useCallback((draft) => {
    setDraftAssignment(draft ? { ...draft, id: draft.id ?? DRAFT_ID } : null);
  }, []);
  const handleDetailDraftChange = useCallback((draft) => {
    setDraftAssignment(draft ? { ...selectedAssignment, ...draft } : null);
  }, [selectedAssignment]);

  const draggedAssignment = useMemo(
    () => (dragAssignmentId != null ? renderedAssignments.find((a) => a.id === dragAssignmentId) ?? null : null),
    [dragAssignmentId, renderedAssignments]
  );

  const todayStr = isoDate(today);
  const viewMonth = focusDate.getMonth();
  const numRows = days.length / 7;
  const showMonthLabel = days.map((d, i) => i > 0 && d.getMonth() !== days[i - 1].getMonth());

  const menuAction = (fn) => () => { fn(); setContextMenu(null); };

  const panelContent = adding ? (
    <AddPanel
      key={adding.seq}
      onAdd={onAdd}
      onUpdate={onUpdate}
      onDelete={onDelete}
      onClose={closePanel}
      initialDueDate={adding.date}
      initialClass={adding.cls}
      onDraftChange={handleAddDraftChange}
    />
  ) : selectedAssignment ? (
    <DetailPanel
      key={selectedAssignment.id}
      a={selectedAssignment}
      onUpdate={onUpdate}
      onDelete={onDelete}
      onClose={closePanel}
      onDraftChange={handleDetailDraftChange}
    />
  ) : null;

  const legend = (
    <Legend
      courses={courses}
      onAdd={onAddCourse}
      onUpdate={onUpdateCourse}
      onClear={() => { closePanel(); onClearCourses(); }}
      onArchive={onViewArchive}
      onSignOut={onSignOut}
      popUp={!isDesktop}
    />
  );

  return (
    <CourseCtx.Provider value={courseCtx}>
    <div ref={rootRef} className="relative md:rounded-lg md:border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 overflow-hidden flex h-full">

      {/* Calendar column. Right-clicking anywhere here opens the menu; cells add their date. */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden" onContextMenu={(e) => openContextMenu(e)}>

        <div className="flex items-center px-3 py-1.5 border-b border-gray-100 dark:border-gray-800">
          <span className="flex-1 text-sm font-medium text-gray-500 dark:text-gray-400 select-none">
            {MONTH_NAMES[focusDate.getMonth()]} {focusDate.getFullYear()}
          </span>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => shiftWeek(-1)} className={BTN_ICON} title="previous week">↑</button>
            <button type="button" onClick={() => shiftWeek(1)} className={BTN_ICON} title="next week">↓</button>
            <button type="button" onClick={() => onViewDateChange(getWeekStart(new Date()))} className={BTN_ICON} title="this week">
              <ResetIcon />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 border-b border-gray-100 dark:border-gray-800">
          {DAY_LABELS.map((d) => (
            <div key={d} className="py-1 text-center text-[11px] font-medium text-gray-400 dark:text-gray-600 uppercase tracking-wide">
              {d}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 flex-1 min-h-0" style={{ gridTemplateRows: `repeat(${numRows}, minmax(0, 1fr))` }}>
          {days.map((d, i) => {
            const key = isoDate(d);
            const list = byDay.get(key) || [];
            const isToday = key === todayStr;
            const isOtherMonth = d.getMonth() !== viewMonth;
            const isLastRow = Math.floor(i / 7) === numRows - 1;
            const isLastCol = i % 7 === 6;
            const isDropTarget = dropTarget === key;

            // Up to 5 fit; with 6+, show 4 so the "+N more" line has room
            const visible = list.length <= 5 ? list : list.slice(0, 4);
            const overflow = list.length - visible.length;

            const showGhost = isDropTarget && draggedAssignment && (draggedAssignment.due_date || "").slice(0, 10) !== key;
            const ghostColors = draggedAssignment ? colorsFor(draggedAssignment) : null;

            return (
              <div
                key={key}
                data-day={key}
                onContextMenu={(e) => openContextMenu(e, { date: key })}
                onClick={(e) => {
                  if (justDraggedRef.current) { justDraggedRef.current = false; return; }
                  // The header row (day number) always counts as empty space, so it adds even when the day has chips
                  const onHeader = !!e.target.closest("[data-day-header]");
                  const chips = [...e.currentTarget.querySelectorAll("[data-chip-id]")].filter((c) => c.dataset.chipId !== DRAFT_ID);
                  if (chips.length && !onHeader) {
                    // Near-miss on a chip selects it; anywhere above the last chip does nothing;
                    // only the empty space below the chips adds an assignment
                    let nearest = null;
                    let nearestDist = Infinity;
                    for (const chip of chips) {
                      const r = chip.getBoundingClientRect();
                      const dist = Math.max(r.top - e.clientY, e.clientY - r.bottom, 0);
                      if (dist < nearestDist) { nearest = chip; nearestDist = dist; }
                    }
                    if (nearestDist <= CHIP_MISCLICK_PX) {
                      const a = list.find((item) => String(item.id) === nearest.dataset.chipId);
                      if (a) selectEvent(a);
                      return;
                    }
                    const listBottom = e.currentTarget.querySelector("[data-day-items]").getBoundingClientRect().bottom;
                    if (e.clientY < listBottom + CHIP_MISCLICK_PX) return;
                  }
                  // A click that already does something (closing the menu, details or new-assignment draft)
                  // doesn't also add; adding takes a second click
                  if (contextMenu) return;
                  if (adding) { if (draftIsEmpty) closePanel(); return; }
                  if (selectedId != null) { closePanel(); return; }
                  openAdd(key);
                }}
                className={[
                  // Border color is set on every cell so a cell gaining its first border doesn't fade in
                  "p-1 md:p-1.5 overflow-hidden transition-colors border-gray-100 dark:border-gray-800 select-none cursor-pointer",
                  !isLastRow ? "border-b" : "",
                  !isLastCol ? "border-r" : "",
                  isDropTarget ? "bg-blue-50 dark:bg-blue-900/20" : "",
                ].join(" ")}
              >
                <div className="mb-1 flex items-center justify-between" data-day-header>
                  <span className={[
                    "inline-flex items-center justify-center w-5 h-5 rounded-full text-[11px] leading-[0]",
                    isToday
                      ? "ring-1 ring-gray-500 dark:ring-gray-300 text-gray-900 dark:text-gray-100 font-semibold"
                      : isOtherMonth
                      ? "text-gray-300 dark:text-gray-700"
                      : "text-gray-600 dark:text-gray-400",
                  ].join(" ")}>
                    {d.getDate()}
                  </span>
                  {showMonthLabel[i] && (
                    <span className={`text-[9px] font-medium uppercase tracking-wider leading-none ${isOtherMonth ? "text-gray-300 dark:text-gray-700" : "text-gray-400 dark:text-gray-500"}`}>
                      {MONTH_NAMES[d.getMonth()].slice(0, 3)}
                    </span>
                  )}
                </div>

                <div className="flex flex-col gap-0.5" data-day-items>
                  {visible.map((a) => {
                    const colors = colorsFor(a);
                    const isSelected = selectedId === a.id;
                    const isDone = a.status === "done";
                    const isShort = a.length === "short";
                    const isMedium = a.length === "medium";
                    const whiteBorder = isSelected && !isDone;

                    const chipBg = isDone || a.status === "almost done"
                      ? "transparent"
                      : a.status === "not started" ? colors.bgStrong : colors.bgFaint;

                    return (
                      <button
                        key={a.id || `${a.title}_${key}`}
                        data-chip-id={a.id}
                        type="button"
                        onMouseDown={(e) => {
                          if (e.button !== 0 || a.preview) return;
                          dragRef.current = { assignment: a, startX: e.clientX, startY: e.clientY, started: false };
                        }}
                        onContextMenu={(e) => openContextMenu(e, { assignment: a, date: key })}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (justDraggedRef.current) { justDraggedRef.current = false; return; }
                          selectEvent(a);
                        }}
                        style={{
                          borderColor: whiteBorder ? "#fff" : colors.border,
                          background: chipBg,
                          ...(isShort && !whiteBorder ? { borderStyle: "dotted", borderWidth: "3px" } : {}),
                        }}
                        className={[
                          "w-full text-left border-2 rounded px-1 py-0.5 transition-colors",
                          isSelected ? "cursor-grab active:cursor-grabbing" : "",
                          a.preview ? "cursor-default" : "",
                          !isShort && isMedium ? "border-dashed" : "",
                          isDone || dragAssignmentId === a.id ? "opacity-30" : "",
                        ].join(" ")}
                        title={a.preview ? `preset ${a.color + 1}: ${a.title}` : `${a.title || "(untitled)"} · ${a.class} · ${a.length}`}
                      >
                        <div className="flex items-center gap-1">
                          {a.starred ? <StarIcon /> : <span className="hidden md:inline-block w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: colors.dot }} />}
                          {/* Phones: the name gets the full width; a time that doesn't fit after it wraps out of view */}
                          <div className="flex-1 min-w-0 flex flex-wrap md:flex-nowrap items-center content-start gap-x-1 h-[11px] md:h-auto overflow-hidden md:overflow-visible">
                            <span className="text-[11px] leading-none truncate max-w-full md:flex-1" style={{ color: colors.label }}>
                              {a.title || "(untitled)"}
                            </span>
                            {a.due_time && (
                              <span className="text-[10px] leading-none opacity-60 flex-shrink-0 whitespace-nowrap" style={{ color: colors.label }}>
                                {fmtTime(a.due_time)}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                  {overflow > 0 && (
                    <div className="text-[10px] text-gray-400 dark:text-gray-600 px-0.5">+{overflow} more</div>
                  )}
                  {showGhost && (
                    <div
                      className={[
                        "w-full border-2 rounded px-1 py-0.5 pointer-events-none opacity-50",
                        draggedAssignment.length === "medium" ? "border-dashed" : "",
                      ].join(" ")}
                      style={{
                        borderColor: ghostColors.border,
                        background: ghostColors.bgStrong,
                        ...(draggedAssignment.length === "short" ? { borderStyle: "dotted", borderWidth: "3px" } : {}),
                      }}
                    >
                      <div className="flex items-center gap-1">
                        {draggedAssignment.starred ? <StarIcon /> : <span className="hidden md:inline-block w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: ghostColors.dot }} />}
                        <span className="text-[11px] leading-none truncate flex-1" style={{ color: ghostColors.label }}>
                          {draggedAssignment.title || "(untitled)"}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Phones: the course list sits under the grid instead of in a sidebar */}
        {!isDesktop && (
          <div className="px-3 py-2 border-t border-gray-100 dark:border-gray-800" onContextMenu={(e) => e.stopPropagation()}>
            {legend}
          </div>
        )}
      </div>

      {/* Desktop sidebar: courses, then details / new assignment / placeholder */}
      {isDesktop && (
        <div
          ref={panelRef}
          className="w-52 flex-shrink-0 border-l border-gray-100 dark:border-gray-800 flex flex-col"
          onMouseDown={(e) => e.stopPropagation()}
        >
          <div className="px-3 py-2.5 border-b border-gray-100 dark:border-gray-800 flex-shrink-0">{legend}</div>
          <div className="flex-1 min-h-0 flex flex-col">{panelContent || <PlaceholderPanel />}</div>
        </div>
      )}

      {/* Phones: details / new assignment as a centered popup */}
      {!isDesktop && panelContent && (
        <div className="fixed inset-0 z-[90] bg-black/60 flex items-center justify-center p-4" onClick={closePanel}>
          <div
            ref={panelRef}
            className="w-full max-w-sm max-h-[85dvh] flex flex-col rounded-lg border border-gray-700 bg-gray-900 shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
          >
            {panelContent}
          </div>
        </div>
      )}

      {contextMenu ? (() => {
        const a = contextMenu.assignment;
        const nextStatus = a ? getNextStatus(a.status) : null;
        return (
          <div
            ref={menuRef}
            className="absolute z-[100] w-40 rounded-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 shadow-lg py-1"
            style={{ left: contextMenu.x, top: contextMenu.y }}
            onClick={(e) => e.stopPropagation()}
            onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); }}
          >
            {a && nextStatus && nextStatus !== "done" && (
              <button type="button" className={MENU_ITEM} onClick={menuAction(() => onUpdate(a.id, { status: nextStatus }))}>
                {`mark ${nextStatus}`}
              </button>
            )}
            {a && (
              <button type="button" className={MENU_ITEM} onClick={menuAction(() => onUpdate(a.id, { status: "done" }))}>
                mark done
              </button>
            )}
            {a && (
              <button type="button" className={MENU_ITEM} onClick={menuAction(() => onUpdate(a.id, { starred: !a.starred }))}>
                {a.starred ? "remove star" : "add star"}
              </button>
            )}

            {/* add assignment › course submenu: opens on hover, or on tap for touch screens */}
            <div className="relative group/sub">
              <button
                type="button"
                onClick={() => setContextMenu((prev) => (prev ? { ...prev, subOpen: !prev.subOpen } : prev))}
                className={`${MENU_ITEM} flex items-center justify-between cursor-default group-hover/sub:bg-gray-100 dark:group-hover/sub:bg-gray-800`}
              >
                <span>add assignment</span>
                <span className="text-gray-400 dark:text-gray-500">›</span>
              </button>
              <div
                className={[
                  "absolute group-hover/sub:block w-40 max-h-80 overflow-y-auto rounded-md border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 shadow-lg py-1",
                  contextMenu.subOpen ? "block" : "hidden",
                  contextMenu.flipSub ? "right-full" : "left-full",
                  contextMenu.subUp ? "-bottom-1" : "-top-1",
                ].join(" ")}
              >
                {courses.length ? courses.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={`${MENU_ITEM} flex items-center gap-1.5`}
                    onClick={() => openAdd(contextMenu.date, c.name)}
                  >
                    <span className="inline-block w-2 h-2 rounded-full flex-shrink-0" style={{ background: presetHex(c.color) }} />
                    <span className="truncate">{c.name}</span>
                  </button>
                )) : (
                  <div className={`${MENU_ITEM} text-gray-500 dark:text-gray-500 hover:bg-transparent dark:hover:bg-transparent`}>no courses yet</div>
                )}
              </div>
            </div>

            {a && (
              <>
                <div className="my-1 border-t border-gray-100 dark:border-gray-800" />
                <button
                  type="button"
                  className={MENU_ITEM.replace("text-gray-700 dark:text-gray-200", "text-red-600 dark:text-red-400")}
                  onClick={menuAction(() => {
                    if (selectedId === a.id) closePanel();
                    onDelete(a.id);
                  })}
                >
                  delete
                </button>
              </>
            )}
          </div>
        );
      })() : null}
    </div>
    </CourseCtx.Provider>
  );
}
