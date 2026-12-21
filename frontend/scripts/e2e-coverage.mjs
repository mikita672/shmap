import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import ts from "typescript";

const ROOT = new URL("..", import.meta.url).pathname;
const MAESTRO = join(ROOT, ".maestro");
const SOURCE_DIRS = ["app", "components", "providers"];
const INTERACTIVE_PROPS = new Set([
  "onPress",
  "onLongPress",
  "onChangeText",
  "onValueChange",
  "onRefresh",
]);

const toPosix = (path) => path.split(sep).join("/");
const rel = (path) => toPosix(relative(ROOT, path));

function listFiles(dir, extensions) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .filter((path) => extensions.some((extension) => path.endsWith(extension)))
    .sort();
}

const parsed = new Map();

function parse(path) {
  if (!parsed.has(path)) {
    parsed.set(
      path,
      ts.createSourceFile(
        path,
        readFileSync(path, "utf8"),
        ts.ScriptTarget.Latest,
        true,
        ts.ScriptKind.TSX,
      ),
    );
  }
  return parsed.get(path);
}

function walk(node, visit) {
  visit(node);
  ts.forEachChild(node, (child) => walk(child, visit));
}

const lineOf = (sourceFile, node) =>
  sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1;

function propName(name) {
  if (ts.isIdentifier(name) || ts.isStringLiteral(name)) return name.text;
  if (ts.isJsxNamespacedName(name))
    return `${name.namespace.text}:${name.name.text}`;
  return undefined;
}

const WILDCARD = "\u0000";

const isTestIdName = (name) => name === "testID" || name?.endsWith("TestID");

function idValues(expression) {
  const values = [];
  const collect = (node) => {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      values.push({ kind: "exact", value: node.text });
      return;
    }
    if (ts.isTemplateExpression(node)) {
      values.push({
        kind: "template",
        value: node.head.text,
        parts: [
          node.head.text,
          ...node.templateSpans.map((span) => span.literal.text),
        ],
      });
      return;
    }
    if (ts.isConditionalExpression(node)) {
      collect(node.whenTrue);
      collect(node.whenFalse);
      return;
    }
    ts.forEachChild(node, collect);
  };
  collect(expression);
  return values;
}

function attributeInitializer(attribute) {
  const { initializer } = attribute;
  if (!initializer) return undefined;
  if (ts.isJsxExpression(initializer)) return initializer.expression;
  return initializer;
}

function scanSource(path) {
  const sourceFile = parse(path);
  const ids = [];
  const elements = [];

  walk(sourceFile, (node) => {
    if (ts.isJsxAttribute(node) && isTestIdName(propName(node.name))) {
      const expression = attributeInitializer(node);
      if (expression) {
        for (const id of idValues(expression)) {
          ids.push({ ...id, file: rel(path), line: lineOf(sourceFile, node) });
        }
      }
    }
    if (ts.isPropertyAssignment(node) && isTestIdName(propName(node.name))) {
      for (const id of idValues(node.initializer)) {
        ids.push({ ...id, file: rel(path), line: lineOf(sourceFile, node) });
      }
    }
    if (ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) {
      const tag = node.tagName.getText(sourceFile);
      const attributes = node.attributes.properties;
      const names = attributes
        .filter(ts.isJsxAttribute)
        .map((attribute) => propName(attribute.name));
      const hasId = (properties) =>
        properties.some(
          (attribute) =>
            ts.isJsxSpreadAttribute(attribute) ||
            propName(attribute.name) === "testID",
        );
      const interactive = names.filter((name) => INTERACTIVE_PROPS.has(name));
      const isLink = tag === "Link" && names.includes("href");
      if (interactive.length === 0 && !isLink) return;

      let covered = hasId(attributes);
      if (
        !covered &&
        isLink &&
        names.includes("asChild") &&
        ts.isJsxOpeningElement(node)
      ) {
        const child = node.parent.children.find(
          (candidate) =>
            ts.isJsxElement(candidate) || ts.isJsxSelfClosingElement(candidate),
        );
        const childAttributes = child
          ? (ts.isJsxElement(child) ? child.openingElement : child).attributes
              .properties
          : [];
        covered = hasId(childAttributes);
      }
      elements.push({
        file: rel(path),
        line: lineOf(sourceFile, node),
        tag,
        props: isLink ? ["href", ...interactive] : interactive,
        covered,
      });
    }
  });

  return { ids, elements };
}

function resolveModule(specifier) {
  if (!specifier.startsWith("@/")) return undefined;
  const base = join(ROOT, specifier.slice(2));
  return [".tsx", ".ts", "/index.tsx", "/index.ts"]
    .map((suffix) => base + suffix)
    .find((candidate) => existsSync(candidate));
}

function reExportTarget(path) {
  const sourceFile = parse(path);
  for (const statement of sourceFile.statements) {
    if (
      ts.isExportDeclaration(statement) &&
      statement.moduleSpecifier &&
      ts.isStringLiteral(statement.moduleSpecifier) &&
      statement.exportClause &&
      ts.isNamedExports(statement.exportClause) &&
      statement.exportClause.elements.some(
        (element) => element.name.text === "default",
      )
    ) {
      return resolveModule(statement.moduleSpecifier.text);
    }
  }
  return undefined;
}

const profileScope = (route) =>
  route.startsWith("app/(tabs)/friends/") ? "tabs" : "root";

function readFlows() {
  const files = [
    ...listFiles(join(MAESTRO, "flows"), [".yaml", ".yml"]),
    ...listFiles(join(MAESTRO, "subflows"), [".yaml", ".yml"]),
  ];
  const ids = new Set();
  const knownBug = new Map();
  for (const path of files) {
    const text = readFileSync(path, "utf8");
    if (/^\s*-\s*["']?known-bug["']?\s*$/m.test(text)) {
      knownBug.set(toPosix(relative(MAESTRO, path)), idsIn(text));
      continue;
    }
    for (const id of idsIn(text)) ids.add(id);
  }
  return { count: files.length, ids: [...ids], knownBug };
}

function idsIn(text) {
  return [
    ...text.matchAll(
      /(?:^|[\s{,-])(?:id|[A-Z_]*ID):\s*(["']?)((?:\$\{[^}]*\}|[^"'\s,}#])+)\1/gm,
    ),
  ].map((match) => match[2].replace(/\$\{[^}]*\}/g, WILDCARD));
}

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function matchesFlowId(flowId, id) {
  if (flowId === id || flowId.startsWith(`${id}-`)) return true;
  if (flowId.includes(WILDCARD)) return false;
  try {
    return new RegExp(`^(?:${flowId})$`).test(id);
  } catch {
    return false;
  }
}

function isUsed(id, flowIds) {
  if (id.kind === "exact")
    return flowIds.some((flowId) => matchesFlowId(flowId, id.value));
  const pattern = new RegExp(`^${id.parts.map(escapeRegExp).join(".+")}$`);
  return flowIds.some((flowId) =>
    pattern.test(flowId.replaceAll(WILDCARD, "x")),
  );
}

const config = JSON.parse(readFileSync(join(MAESTRO, "coverage.json"), "utf8"));
const redirects = config.redirects ?? {};
const noId = config.noId ?? [];
const exclusions = config.exclusions ?? [];
const knownBugIds = config.knownBugIds ?? [];
const flows = readFlows();
const flowExists = (flow) => existsSync(join(MAESTRO, flow));

const sources = SOURCE_DIRS.flatMap((dir) =>
  listFiles(join(ROOT, dir), [".tsx"]),
);
const scans = new Map(sources.map((path) => [rel(path), scanSource(path)]));

const routes = listFiles(join(ROOT, "app"), [".tsx"])
  .map(rel)
  .filter((route) => !route.endsWith("/_layout.tsx"));

const routeResults = routes.map((route) => {
  if (redirects[route]) {
    return {
      route,
      status: flowExists(redirects[route]) ? "opened" : "missing-flow",
    };
  }
  const target = reExportTarget(join(ROOT, route));
  const screenFile = target ? rel(target) : route;
  const screenIds = (scans.get(screenFile)?.ids ?? [])
    .filter((id) => id.value.startsWith("screen-"))
    .map((id) =>
      target && id.kind === "template"
        ? { kind: "exact", value: id.parts.join(profileScope(route)) }
        : id,
    );
  if (screenIds.length === 0) return { route, status: "no-id" };
  const used = screenIds.some((id) => isUsed(id, flows.ids));
  return {
    route,
    status: used ? "opened" : "unused",
    ids: screenIds.map((id) => id.value),
  };
});

const noIdKey = (entry) => `${entry.file}#${entry.element}`;
const noIdKeys = new Map(noId.map((entry) => [noIdKey(entry), entry]));
const allElements = [...scans.values()].flatMap((scan) => scan.elements);
const missingIds = allElements.filter(
  (element) =>
    !element.covered && !noIdKeys.has(`${element.file}#${element.tag}`),
);
const staleNoId = noId.filter(
  (entry) =>
    !allElements.some(
      (element) =>
        !element.covered && `${element.file}#${element.tag}` === noIdKey(entry),
    ),
);

const allIds = [...scans.values()].flatMap((scan) => scan.ids);
const trackedIds = allIds.filter(
  (id) => !(id.kind === "template" && id.parts.every((part) => part === "")),
);
const idLabel = (id) =>
  id.kind === "template" ? id.parts.join("…") : id.value;
const knownBugKey = (entry) => `${entry.file}#${entry.id}`;
const waiverFor = (id) =>
  knownBugIds.find(
    (entry) =>
      entry.file === id.file &&
      entry.id === idLabel(id) &&
      isUsed(id, flows.knownBug.get(entry.flow) ?? []),
  );
const idsNoFlowUses = trackedIds.filter((id) => !isUsed(id, flows.ids));
const waitingIds = idsNoFlowUses.filter((id) => waiverFor(id));
const unusedIds = idsNoFlowUses.filter((id) => !waiverFor(id));
const staleKnownBugIds = knownBugIds.filter(
  (entry) => !waitingIds.some((id) => waiverFor(id) === entry),
);

const configFlows = [
  ...Object.entries(redirects).map(([route, flow]) => ({
    where: `redirects["${route}"]`,
    flow,
  })),
  ...noId.map((entry) => ({
    where: `noId ${noIdKey(entry)}`,
    flow: entry.flow,
  })),
  ...exclusions.map((entry) => ({
    where: `exclusions "${entry.what}"`,
    flow: entry.flow,
  })),
  ...knownBugIds.map((entry) => ({
    where: `knownBugIds ${knownBugKey(entry)}`,
    flow: entry.flow,
  })),
];
const missingFlows = configFlows.filter(
  (entry) => !entry.flow || !flowExists(entry.flow),
);
const unknownRedirects = Object.keys(redirects).filter(
  (route) => !routes.includes(route),
);
const exclusionsWithoutReason = exclusions.filter((entry) => !entry.reason);

function groupByFile(items, format) {
  const byFile = new Map();
  for (const item of items) {
    byFile.set(item.file, [...(byFile.get(item.file) ?? []), format(item)]);
  }
  return [...byFile].map(
    ([file, entries]) => `  ${file}: ${entries.join(", ")}`,
  );
}

function section(title, lines) {
  if (lines.length === 0) return;
  console.log(`\n${title}`);
  for (const line of lines) console.log(line);
}

const opened = routeResults.filter((result) => result.status === "opened");
section(
  `Routes without a screen-* testID (${routeResults.filter((r) => r.status === "no-id").length})`,
  routeResults.filter((r) => r.status === "no-id").map((r) => `  ${r.route}`),
);
section(
  `Routes no flow opens (${routeResults.filter((r) => r.status === "unused").length})`,
  routeResults
    .filter((r) => r.status === "unused")
    .map((r) => `  ${r.route} (${r.ids.join(", ")})`),
);
section(
  `Interactive elements without testID (${missingIds.length})`,
  groupByFile(missingIds, (element) => `${element.line} ${element.tag}`),
);
section(
  `testIDs no flow uses (${unusedIds.length})`,
  groupByFile(unusedIds, (id) => `${id.line} ${idLabel(id)}`),
);
section(
  `testIDs only a known-bug flow uses (${waitingIds.length})`,
  waitingIds.map((id) => {
    const entry = waiverFor(id);
    return `  ${id.file}: ${id.line} ${idLabel(id)} (${entry.bug}, ${entry.flow})`;
  }),
);
section(
  `coverage.json flows that don't exist (${missingFlows.length})`,
  missingFlows.map((entry) => `  ${entry.where}: ${entry.flow ?? "(no flow)"}`),
);
section(
  `coverage.json redirects that aren't routes (${unknownRedirects.length})`,
  unknownRedirects.map((route) => `  ${route}`),
);
section(
  `coverage.json noId entries that match nothing (${staleNoId.length})`,
  staleNoId.map((entry) => `  ${noIdKey(entry)}`),
);
section(
  `coverage.json knownBugIds entries that waive nothing (${staleKnownBugIds.length})`,
  staleKnownBugIds.map((entry) => `  ${knownBugKey(entry)}`),
);
section(
  `coverage.json exclusions without a reason (${exclusionsWithoutReason.length})`,
  exclusionsWithoutReason.map((entry) => `  ${entry.what}`),
);
section(
  `Flows tagged known-bug, not run (${flows.knownBug.size})`,
  [...flows.knownBug.keys()].map((flow) => `  ${flow}`),
);

const coveredElements = allElements.length - missingIds.length;
const usedIds = trackedIds.length - idsNoFlowUses.length;
console.log(`
Summary
  Routes opened:        ${opened.length}/${routes.length}
  Interactive elements: ${coveredElements}/${allElements.length} with a testID (${noId.length} noId entries)
  testIDs used:         ${usedIds}/${trackedIds.length} (${waitingIds.length} only in known-bug flows)
  Flows read:           ${flows.count} (${flows.ids.length} distinct ids)
  Exclusions:           ${exclusions.length}`);

const gaps =
  routes.length -
  opened.length +
  missingIds.length +
  unusedIds.length +
  missingFlows.length +
  unknownRedirects.length +
  staleNoId.length +
  staleKnownBugIds.length +
  exclusionsWithoutReason.length;

if (gaps > 0) {
  console.log(`\nE2E coverage: ${gaps} gaps`);
  process.exit(1);
}
console.log("\nE2E coverage: complete");
