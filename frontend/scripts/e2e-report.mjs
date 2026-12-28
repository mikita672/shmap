import { appendFileSync, existsSync, readFileSync } from "node:fs";

const TESTCASE =
  /<testcase\b((?:\s+[\w:.-]+="[^"]*")*)\s*(?:\/>|>([\s\S]*?)<\/testcase>)/g;
const FAILURE = /<failure\b[^>]*>([\s\S]*?)<\/failure>/;
const NAMED_ENTITIES = { lt: "<", gt: ">", quot: '"', apos: "'", amp: "&" };

function decode(text) {
  return text.replace(
    /&(?:#x([\da-f]+)|#(\d+)|(lt|gt|quot|apos|amp));/gi,
    (_, hex, decimal, name) =>
      name
        ? NAMED_ENTITIES[name.toLowerCase()]
        : String.fromCodePoint(hex ? parseInt(hex, 16) : Number(decimal)),
  );
}

export function readReport(path) {
  const results = new Map();
  if (!existsSync(path)) return results;
  for (const [, attributes, body = ""] of readFileSync(path, "utf8").matchAll(
    TESTCASE,
  )) {
    const attribute = (name) =>
      decode(new RegExp(`\\s${name}="([^"]*)"`).exec(attributes)?.[1] ?? "");
    results.set(attribute("file"), {
      name: attribute("name"),
      passed: attribute("status") === "SUCCESS",
      failure: decode(FAILURE.exec(body)?.[1] ?? "").trim(),
    });
  }
  return results;
}

const reasonOf = (result) => result?.failure || "No result in the report";

const escapeCommand = (text) =>
  text.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");

const escapeCell = (text) =>
  text
    .replace(/\s+/g, " ")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/\|/g, "\\|");

function annotate({ file, name, passed, firstReason, secondReason }) {
  const message = passed
    ? `${name}\nPassed only on the second try. First try: ${firstReason}`
    : `${name}\nFailed twice. Second try: ${secondReason}`;
  const [level, title] = passed
    ? ["warning", "Flaky flow"]
    : ["error", "Failed flow"];
  console.log(
    `::${level} file=frontend/${file},title=${title}::${escapeCommand(message)}`,
  );
}

function summaryOf(title, flows) {
  const rows = flows.map(
    ({ file, name, passed, firstReason, secondReason }) =>
      `| ${escapeCell(name)}<br>\`${file}\` | ${escapeCell(firstReason)} | ${
        passed ? "Passed" : `**Failed:** ${escapeCell(secondReason)}`
      } |`,
  );
  return [
    `### ${title}`,
    "",
    "| Flow | First try | Second try |",
    "| --- | --- | --- |",
    ...rows,
    "",
    "",
  ].join("\n");
}

export function reportRetry(part, files, first, second) {
  const flows = files.map((file) => ({
    file,
    name: (second.get(file) ?? first.get(file))?.name ?? file,
    passed: second.get(file)?.passed ?? false,
    firstReason: reasonOf(first.get(file)),
    secondReason: reasonOf(second.get(file)),
  }));
  const flaky = flows.filter(({ passed }) => passed).length;
  const title = `Part ${part}: ${flaky} passed on the second try, ${flows.length - flaky} failed twice`;

  console.log(`\n${title}`);
  for (const { file, passed } of flows) {
    console.log(`${passed ? "flaky " : "failed"}  ${file}`);
  }
  if (process.env.GITHUB_ACTIONS === "true") flows.forEach(annotate);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, summaryOf(title, flows));
  }
}
