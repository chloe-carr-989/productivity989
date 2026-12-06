// Course editing pieces shared by the calendar's course list and the "all courses" page
import { PRESETS, presetHex } from "./colors";

export const MENU_ITEM = "w-full px-3 py-2.5 md:py-1.5 text-left text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800";
// Fixed height so swapping the name for an input doesn't move anything
export const NAME_INPUT = "flex-1 min-w-0 h-7 md:h-5 text-base md:text-sm leading-none border border-gray-600 rounded px-1.5 py-0 bg-gray-800 text-gray-100";
export const NAME_EDITABLE = "cursor-text underline decoration-dotted decoration-gray-600 underline-offset-4 hover:text-gray-200";

// A course's color dot; a button when it can be changed. data-legend-pop = doesn't count as an outside click.
export function ColorDot({ color, editable, ...props }) {
  const cls = "flex-shrink-0 w-6 h-6 md:w-4 md:h-4 rounded-full flex items-center justify-center ring-1";
  const dot = <span className="inline-block w-2 h-2 rounded-full" style={{ background: presetHex(color) }} />;
  if (!editable) return <span className={`${cls} ring-transparent`}>{dot}</span>;
  return (
    <button type="button" data-legend-pop title="change color" className={`${cls} ring-gray-600 hover:ring-gray-400`} {...props}>
      {dot}
    </button>
  );
}

export function ColorMenu({ color, onPick, up = false }) {
  return (
    <div
      data-legend-pop
      className={`absolute z-[110] left-0 ${up ? "bottom-full mb-1" : "top-full mt-1"} w-44 max-h-72 overflow-y-auto rounded-md border border-gray-700 bg-gray-900 shadow-lg py-1`}
    >
      {PRESETS.map((p, i) => (
        <button
          key={p.name}
          type="button"
          onMouseDown={(e) => e.preventDefault()} // keep a new row's input focused
          onClick={() => onPick(i)}
          className={`${MENU_ITEM} flex items-center gap-2 ${i === color ? "bg-gray-800" : ""}`}
        >
          <span className="inline-block w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: p.hex }} />
          {p.name}
        </button>
      ))}
    </div>
  );
}
