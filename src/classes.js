// Fall 2026 classes. Assignments store the class name in `course`.
// Tailwind class strings must stay literal so the JIT scanner picks them up.
const CLASS_DEFS = [
  { name: "Pen Testing",        dot: "bg-red-500",     border: "border-red-400 dark:border-red-600",         label: "text-red-700 dark:text-red-300",         bgStrong: "bg-red-200 dark:bg-red-900/70",         bgFaint: "bg-red-200/45 dark:bg-red-900/40" },
  { name: "Magic Toybox",       dot: "bg-orange-500",  border: "border-orange-400 dark:border-orange-600",   label: "text-orange-700 dark:text-orange-300",   bgStrong: "bg-orange-200 dark:bg-orange-900/70",   bgFaint: "bg-orange-200/45 dark:bg-orange-900/40" },
  { name: "Data Visualization", dot: "bg-yellow-500",  border: "border-yellow-400 dark:border-yellow-600",   label: "text-yellow-700 dark:text-yellow-300",   bgStrong: "bg-yellow-200 dark:bg-yellow-900/70",   bgFaint: "bg-yellow-200/45 dark:bg-yellow-900/40" },
  { name: "AI Agents",          dot: "bg-emerald-500", border: "border-emerald-400 dark:border-emerald-600", label: "text-emerald-700 dark:text-emerald-300", bgStrong: "bg-emerald-200 dark:bg-emerald-900/70", bgFaint: "bg-emerald-200/45 dark:bg-emerald-900/40" },
  { name: "Stats",              dot: "bg-sky-500",     border: "border-sky-400 dark:border-sky-600",         label: "text-sky-700 dark:text-sky-300",         bgStrong: "bg-sky-200 dark:bg-sky-900/70",         bgFaint: "bg-sky-200/45 dark:bg-sky-900/40" },
  { name: "SSG",                dot: "bg-blue-500",    border: "border-blue-400 dark:border-blue-600",       label: "text-blue-700 dark:text-blue-300",       bgStrong: "bg-blue-200 dark:bg-blue-900/70",       bgFaint: "bg-blue-200/45 dark:bg-blue-900/40" },
  { name: "Project Team",       dot: "bg-purple-500",  border: "border-purple-400 dark:border-purple-600",   label: "text-purple-700 dark:text-purple-300",   bgStrong: "bg-purple-200 dark:bg-purple-900/70",   bgFaint: "bg-purple-200/45 dark:bg-purple-900/40" },
  { name: "Applied ML",         dot: "bg-fuchsia-500", border: "border-fuchsia-400 dark:border-fuchsia-600", label: "text-fuchsia-700 dark:text-fuchsia-300", bgStrong: "bg-fuchsia-200 dark:bg-fuchsia-900/70", bgFaint: "bg-fuchsia-200/45 dark:bg-fuchsia-900/40" },
];

export const CLASSES = CLASS_DEFS.map((c) => c.name);

const FALLBACK = {
  dot: "bg-gray-500",
  border: "border-gray-400 dark:border-gray-600",
  label: "text-gray-600 dark:text-gray-400",
  bgStrong: "bg-gray-200 dark:bg-gray-800/70",
  bgFaint: "bg-gray-200/45 dark:bg-gray-800/40",
};

const BY_NAME = Object.fromEntries(CLASS_DEFS.map((c) => [c.name, c]));

export function classColors(name) {
  return BY_NAME[name] || FALLBACK;
}
