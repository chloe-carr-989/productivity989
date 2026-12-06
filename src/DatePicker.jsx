import { useEffect, useState } from "react";
import Icon from "./Icon";

const NAV_BTN =
  "w-9 h-9 md:w-6 md:h-6 flex items-center justify-center rounded text-gray-400 hover:text-gray-100 hover:bg-gray-800";

// Popup for jumping to a date: centered on phones, attached under the month name on desktop.
// The backdrop takes the outside click, so closing doesn't also add or select something.
export default function DatePicker({ initial, monthNames, dayLabels, onPick, onClose }) {
  const [month, setMonth] = useState(() => new Date(initial.getFullYear(), initial.getMonth(), 1));
  const y = month.getFullYear();
  const m = month.getMonth();
  const today = new Date().toDateString();
  // Always 6 weeks, so the popup keeps its height from month to month
  const days = Array.from({ length: 42 }, (_, i) => new Date(y, m, 1 - month.getDay() + i));

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <>
      <div
        className="fixed inset-0 z-[110] bg-black/60 md:bg-transparent"
        onClick={onClose}
        onContextMenu={(e) => { e.preventDefault(); onClose(); }}
      />
      <div
        role="dialog"
        aria-label="go to date"
        className="fixed md:absolute z-[120] left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 md:left-2 md:top-9 md:translate-x-0 md:translate-y-0 w-[calc(100%-2rem)] max-w-sm md:w-60 rounded-lg md:rounded-md border border-gray-700 bg-gray-900 shadow-xl p-3 md:p-2 select-none"
      >
        <div className="flex items-center justify-between mb-2 md:mb-1">
          <button type="button" onClick={() => setMonth(new Date(y, m - 1, 1))} className={NAV_BTN} title="previous month">
            <Icon name="arrow_forward" className="w-4 h-4 md:w-3.5 md:h-3.5 rotate-180" />
          </button>
          <span className="text-base md:text-sm font-medium text-gray-200">{monthNames[m]} {y}</span>
          <button type="button" onClick={() => setMonth(new Date(y, m + 1, 1))} className={NAV_BTN} title="next month">
            <Icon name="arrow_forward" className="w-4 h-4 md:w-3.5 md:h-3.5" />
          </button>
        </div>
        <div className="grid grid-cols-7 text-center">
          {dayLabels.map((d) => (
            <span key={d} className="py-1 text-xs md:text-[10px] text-gray-500">{d.slice(0, 2)}</span>
          ))}
          {days.map((d) => (
            <button
              key={d.toDateString()}
              type="button"
              onClick={() => onPick(d)}
              className={[
                "h-10 md:h-7 rounded text-sm md:text-xs hover:bg-gray-800 active:bg-gray-700",
                d.toDateString() === today ? "ring-1 ring-inset ring-gray-400 font-semibold" : "",
                d.getMonth() === m ? "text-gray-200" : "text-gray-600",
              ].join(" ")}
            >
              {d.getDate()}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
