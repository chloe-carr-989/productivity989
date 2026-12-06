// 15 course color presets, ordered so each next one is as distinct as possible from those before it.
// New courses take the first preset their semester isn't using yet. Courses store the preset index.
export const PRESETS = [
  { name: "purple", hex: "#a855f7" },
  { name: "dark blue", hex: "#2563eb" },
  { name: "green", hex: "#22c55e" },
  { name: "yellow", hex: "#eab308" },
  { name: "red", hex: "#ef4444" },
  { name: "pink", hex: "#ec4899" },
  { name: "cyan", hex: "#06b6d4" },
  { name: "orange", hex: "#f97316" },
  { name: "lime", hex: "#84cc16" },
  { name: "sky", hex: "#7dd3fc" },
  { name: "brown", hex: "#b45309" },
  { name: "teal", hex: "#14b8a6" },
  { name: "magenta", hex: "#d946ef" },
  { name: "lavender", hex: "#c4b5fd" },
  { name: "slate", hex: "#94a3b8" },
];

// Temporary: shows every preset as a fake event on Dec 24-26 so the palette can be judged in place.
// Set to false (or delete it and its use in Calendar.jsx) once the colors are settled.
export const PRESET_PREVIEW = true;
export const PRESET_PREVIEW_DAYS = ["2026-12-24", "2026-12-25", "2026-12-26"];

const GRAY = "#6b7280";

export function presetHex(color) {
  return PRESETS[color]?.hex || GRAY;
}

// Inline styles for a course color (dark theme)
export function colorStyles(color) {
  const hex = presetHex(color);
  return {
    dot: hex,
    border: `color-mix(in srgb, ${hex} 75%, black)`,
    label: `color-mix(in srgb, ${hex} 50%, white)`,
    bgStrong: `color-mix(in srgb, ${hex} 32%, #111827)`,
    bgFaint: `color-mix(in srgb, ${hex} 16%, #111827)`,
  };
}

function hueSat(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  if (!d) return { hue: 0, sat: 0 };
  let hue = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  hue = (hue * 60 + 360) % 360;
  return { hue, sat: d / (1 - Math.abs(max + min - 1)) };
}

// Hue order, red first; grays last
const RANK = PRESETS.map((p) => {
  const { hue, sat } = hueSat(p.hex);
  return sat < 0.35 ? 1000 + hue : hue;
});

export function rainbowRank(color) {
  return RANK[color] ?? 2000;
}

export function sortRainbow(courses) {
  return [...courses].sort((a, b) => rainbowRank(a.color) - rainbowRank(b.color) || a.name.localeCompare(b.name));
}

export function nextColor(courses) {
  const used = new Set(courses.map((c) => c.color));
  const free = PRESETS.findIndex((_, i) => !used.has(i));
  return free === -1 ? courses.length % PRESETS.length : free;
}
