import { useEffect, useRef, useState } from "react";
import Icon from "./Icon";
import { sortRainbow } from "./colors";
import { ColorDot, ColorMenu, NAME_EDITABLE, NAME_INPUT } from "./courseEdit";

const BTN = "h-9 md:h-7 px-3 md:px-2 flex items-center gap-1.5 rounded ring-1 ring-gray-600 text-gray-300 hover:text-gray-100 hover:ring-gray-400 hover:bg-gray-800 text-base md:text-sm";

// Every course from every semester, oldest semester first. Checked courses are on the calendar; changed
// checkmarks are saved on the way back. In edit mode, click a name to retype it or a dot to pick a preset;
// those save right away, like on the calendar.
export default function Archive({ semesters, onUpdate, onBack }) {
  const [checked, setChecked] = useState(
    () => new Set(semesters.flatMap((s) => s.courses.filter((c) => c.active).map((c) => c.id)))
  );
  const [editing, setEditing] = useState(false);
  const [renamingId, setRenamingId] = useState(null);
  const [nameDraft, setNameDraft] = useState("");
  const [pickerId, setPickerId] = useState(null);
  const rootRef = useRef(null);
  const pickerRef = useRef(null);

  useEffect(() => {
    if (pickerId == null) return undefined;
    pickerRef.current?.lastElementChild.scrollIntoView({ block: "nearest" });
    const onDown = (e) => {
      if (!(e.target instanceof Element && e.target.closest("[data-legend-pop]"))) setPickerId(null);
    };
    document.addEventListener("pointerdown", onDown, true);
    return () => document.removeEventListener("pointerdown", onDown, true);
  }, [pickerId]);

  const toggle = (id) =>
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });

  const commitRename = (course, siblings) => {
    const name = nameDraft.trim();
    const taken = siblings.some((c) => c.id !== course.id && c.name.toLowerCase() === name.toLowerCase());
    if (name && name !== course.name && !taken) onUpdate(course.id, { name });
    setRenamingId(null);
  };

  // Tapping a button doesn't always take focus from the input; blurring saves a rename in progress
  const finishRename = () => {
    if (rootRef.current?.contains(document.activeElement)) document.activeElement.blur();
  };

  const renderCourse = (c, siblings) => {
    const on = checked.has(c.id);
    const color = on ? "text-gray-200" : "text-gray-500";
    const toggleTitle = on ? "remove from calendar" : "add to calendar";
    const mark = <Icon name={on ? "check" : "plus"} className={`w-4 h-4 md:w-3.5 md:h-3.5 ${color}`} />;
    const rowCls = "flex items-center gap-1.5 rounded px-1 -mx-1 h-9 md:h-6";

    if (!editing) {
      return (
        <button key={c.id} type="button" onClick={() => toggle(c.id)} title={toggleTitle} className={`${rowCls} w-full hover:bg-gray-800 text-left`}>
          <ColorDot color={c.color} />
          <span className={`flex-1 min-w-0 text-sm truncate ${color}`}>{c.name}</span>
          {mark}
        </button>
      );
    }
    return (
      <div key={c.id} ref={pickerId === c.id ? pickerRef : undefined} className={`${rowCls} relative`}>
        <ColorDot color={c.color} editable onClick={() => setPickerId((p) => (p === c.id ? null : c.id))} />
        {renamingId === c.id ? (
          <input
            autoFocus
            className={NAME_INPUT}
            placeholder="course name"
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
            onBlur={() => commitRename(c, siblings)}
            onKeyDown={(e) => {
              if (e.key === "Enter") { e.preventDefault(); commitRename(c, siblings); }
              if (e.key === "Escape") setRenamingId(null);
            }}
          />
        ) : (
          <span className="flex-1 min-w-0 flex">
            <span className={`text-sm truncate ${color} ${NAME_EDITABLE}`} onClick={() => { finishRename(); setNameDraft(c.name); setRenamingId(c.id); }}>
              {c.name}
            </span>
          </span>
        )}
        <button
          type="button"
          onClick={() => toggle(c.id)}
          title={toggleTitle}
          className="flex-shrink-0 w-8 h-8 md:w-5 md:h-5 -mr-2 md:-mr-[3px] flex items-center justify-center rounded hover:bg-gray-800"
        >
          {mark}
        </button>
        {pickerId === c.id && (
          <ColorMenu color={c.color} onPick={(preset) => { onUpdate(c.id, { color: preset }); setPickerId(null); }} />
        )}
      </div>
    );
  };

  return (
    <div ref={rootRef} className="h-full flex flex-col gap-3 min-h-0 pt-1.5 md:pt-0">
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={() => { finishRename(); onBack(checked); }} className={BTN}>
          <Icon name="arrow_forward" className="w-5 h-5 md:w-4 md:h-4 rotate-180" /> back
        </button>
        <button
          type="button"
          onClick={() => { finishRename(); setPickerId(null); setEditing((v) => !v); }}
          className={`${BTN} ${editing ? "bg-gray-800" : ""}`}
        >
          {editing ? "save" : "edit"}
        </button>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pr-1 pb-1">
          {semesters.map((s, i) => (
            <div key={s.id} className="rounded-lg border border-gray-700 bg-gray-900 p-3 flex flex-col gap-2.5">
              <span className="text-sm font-medium text-gray-200">Semester {i + 1}</span>
              {s.courses.length ? (
                <div className="space-y-0.5">{sortRainbow(s.courses).map((c) => renderCourse(c, s.courses))}</div>
              ) : (
                <p className="text-sm text-gray-600">no courses</p>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
