import { spawnSync } from "node:child_process";
import { join, relative } from "node:path";
import { isKnownBug, listFiles } from "./e2e-flows.mjs";

const ROOT = new URL("..", import.meta.url).pathname;
const USAGE = "Usage: npm run e2e:ci -- <part>/<total> [--list]";

function fail(message) {
  console.error(message);
  process.exit(1);
}

function parsePart(value) {
  const match = /^(\d+)\/(\d+)$/.exec(value ?? "");
  if (!match) fail(USAGE);
  const part = Number(match[1]);
  const total = Number(match[2]);
  if (part < 1 || part > total) {
    fail(`Part ${part} is outside 1-${total}.\n${USAGE}`);
  }
  return { part, total };
}

function flowsOf({ part, total }) {
  return listFiles(join(ROOT, ".maestro/flows"), [".yaml", ".yml"])
    .filter((path) => !isKnownBug(path))
    .filter((_, index) => index % total === part - 1)
    .map((path) => relative(ROOT, path));
}

function runMaestro(flows) {
  const { error, status } = spawnSync(
    "maestro",
    [
      "test",
      "--config",
      ".maestro/config.yaml",
      "--format",
      "JUNIT",
      "--output",
      ".maestro/report.xml",
      ...flows,
    ],
    { cwd: ROOT, stdio: "inherit" },
  );
  if (error) fail(`Could not start maestro: ${error.message}`);
  return status ?? 1;
}

const args = process.argv.slice(2);
const list = args.includes("--list");
const positional = args.filter((arg) => arg !== "--list");
if (positional.length !== 1) fail(USAGE);

const part = parsePart(positional[0]);
const flows = flowsOf(part);
if (flows.length === 0) fail(`Part ${positional[0]} has no flows.`);

if (list) {
  console.log(flows.join("\n"));
} else {
  console.log(`Part ${positional[0]}: ${flows.length} flows`);
  process.exit(runMaestro(flows));
}
