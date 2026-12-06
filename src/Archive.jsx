import { presetHex, sortRainbow } from "./colors";

// Every semester, oldest first, up to four cards per row.
export default function Archive({ semesters, currentId, onBack, onSelect }) {
  return (
    <div className="h-full flex flex-col gap-3 min-h-0">
      <div>
        <button type="button" onClick={onBack} title="back"
          className="h-9 md:h-7 px-3 md:px-2 flex items-center gap-1.5 rounded ring-1 ring-gray-600 text-gray-300 hover:text-gray-100 hover:ring-gray-400 hover:bg-gray-800 text-base md:text-sm">
          <span aria-hidden>←</span> back
        </button>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pr-1 pb-1">
          {semesters.map((s, i) => (
            <div key={s.id} className="rounded-lg border border-gray-700 bg-gray-900 p-3 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2 min-h-[2.25rem] md:min-h-[1.75rem]">
                <span className="text-sm font-medium text-gray-200">Semester {i + 1}</span>
                {s.id === currentId ? (
                  <span className="text-xs text-gray-500">current</span>
                ) : (
                  <button type="button" onClick={() => onSelect(s.id)}
                    className="text-sm md:text-xs px-3 py-1.5 md:px-2 md:py-0.5 rounded border border-gray-700 text-gray-300 hover:bg-gray-800">
                    select
                  </button>
                )}
              </div>
              {s.courses.length ? (
                <div className="space-y-1.5">
                  {sortRainbow(s.courses).map((c) => (
                    <div key={c.id} className="flex items-center gap-1.5">
                      <span className="inline-block w-2 h-2 rounded-full flex-shrink-0" style={{ background: presetHex(c.color) }} />
                      <span className="text-sm text-gray-400 truncate">{c.name}</span>
                    </div>
                  ))}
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
