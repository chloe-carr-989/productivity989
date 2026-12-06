import { useState } from "react";
import { presetHex, sortRainbow } from "./colors";

function PlusIcon() {
  return (
    <svg viewBox="0 0 16 16" className="w-4 h-4 md:w-3.5 md:h-3.5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden>
      <path d="M8 3.5v9M3.5 8h9" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 16 16" className="w-4 h-4 md:w-3.5 md:h-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M3.5 8.5l3 3 6-7" />
    </svg>
  );
}

// Every course from every semester, oldest semester first. Checked courses are on the calendar;
// changes are only saved when you press done.
export default function Archive({ semesters, onBack, onDone }) {
  const [checked, setChecked] = useState(
    () => new Set(semesters.flatMap((s) => s.courses.filter((c) => c.active).map((c) => c.id)))
  );

  const toggle = (id) =>
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });

  const btn = "h-9 md:h-7 px-3 md:px-2 flex items-center gap-1.5 rounded ring-1 ring-gray-600 text-gray-300 hover:text-gray-100 hover:ring-gray-400 hover:bg-gray-800 text-base md:text-sm";

  return (
    <div className="h-full flex flex-col gap-3 min-h-0">
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={onBack} title="back without saving" className={btn}>
          {/* The calendar's ↑ turned left, so the arrows match */}
          <span aria-hidden className="inline-block -rotate-90 text-lg md:text-base leading-none">↑</span> back
        </button>
        <button type="button" onClick={() => onDone(checked)} className={`${btn} bg-gray-800`}>
          done
        </button>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pr-1 pb-1">
          {semesters.map((s, i) => (
            <div key={s.id} className="rounded-lg border border-gray-700 bg-gray-900 p-3 flex flex-col gap-2.5">
              <span className="text-sm font-medium text-gray-200">Semester {i + 1}</span>
              {s.courses.length ? (
                <div className="space-y-0.5">
                  {sortRainbow(s.courses).map((c) => {
                    const on = checked.has(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => toggle(c.id)}
                        title={on ? "remove from calendar" : "add to calendar"}
                        className="w-full flex items-center gap-1.5 rounded px-1 -mx-1 h-9 md:h-6 hover:bg-gray-800 text-left"
                      >
                        <span className="inline-block w-2 h-2 rounded-full flex-shrink-0" style={{ background: presetHex(c.color) }} />
                        <span className={`flex-1 min-w-0 text-sm truncate ${on ? "text-gray-200" : "text-gray-500"}`}>{c.name}</span>
                        <span className={`flex-shrink-0 ${on ? "text-gray-200" : "text-gray-500"}`}>{on ? <CheckIcon /> : <PlusIcon />}</span>
                      </button>
                    );
                  })}
                </div>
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
