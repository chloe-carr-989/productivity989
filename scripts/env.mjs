// Reads one variable from ~/.secrets/productivity.env (PRODUCTIVITY_ENV overrides the path).
// Shell variables are deliberately ignored, so a stale $env: value can't win. Values are never printed.
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const ENV_FILE = process.env.PRODUCTIVITY_ENV || join(homedir(), ".secrets", "productivity.env");

// Value of the last active (not commented-out) KEY=VALUE line, without surrounding quotes.
export function readEnvVar(path, name) {
  if (!existsSync(path)) return "";
  const re = new RegExp(`^\s*(?:export\s+)?${name}\s*=\s*(.*?)\s*$`);
  let value = "";
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = re.exec(line);
    if (m) value = m[1];
  }
  if (value.length >= 2 && (value[0] === '"' || value[0] === "'") && value.at(-1) === value[0]) {
    value = value.slice(1, -1);
  }
  return value;
}
