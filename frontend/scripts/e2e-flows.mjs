import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

export function listFiles(dir, extensions) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .filter((path) => extensions.some((extension) => path.endsWith(extension)))
    .sort();
}

export const isKnownBug = (path) =>
  /^\s*-\s*["']?known-bug["']?\s*$/m.test(readFileSync(path, "utf8"));
