import type { OxlintConfig } from "oxlint";

type Rules = NonNullable<OxlintConfig["rules"]>;
type Override = NonNullable<OxlintConfig["overrides"]>[number];
type Severity = Exclude<NonNullable<Rules["no-debugger"]>, readonly unknown[]>;
type Setting<Entry> = Severity | [Severity, ...Entry[]];
type EntryOf<Rule> = Rule extends [Severity, ...infer Entries] ? Entries[number] : never;
type Property = EntryOf<Rules["no-restricted-properties"]>;
type Import = EntryOf<Rules["no-restricted-imports"]>;

type Guard<Entry> = {
  readonly entries: readonly Entry[];
  readonly nameOf: (entry: Entry) => string | undefined;
};

const ENV_MODULE = "**/src/modules/env/**";
const OFF: ReadonlySet<Severity> = new Set<Severity>(["off", "allow", 0]);
const CONFIGURATION =
  "In an app, read configuration from the env Module's Entry point, src/modules/env/index.ts, which parses process.env once at startup: add this variable to the schema there and import `env` from it. In a library, take it from the caller as a parameter.";

const PROPERTIES: Guard<Property> = {
  entries: [
    { object: "process", property: "env", message: CONFIGURATION },
    { object: "globalThis", property: "process", message: CONFIGURATION },
  ],
  nameOf: ({ object = "*", property = "*" }) => `${object}.${property}`,
};

const IMPORTS: Guard<Import> = {
  entries: [
    { name: "process", message: CONFIGURATION },
    { name: "node:process", message: CONFIGURATION },
  ],
  nameOf: (entry) => {
    if (typeof entry === "string") return entry;
    return "name" in entry ? entry.name : undefined;
  },
};

function read<Entry>(setting: Setting<Entry>): {
  readonly severity: Severity;
  readonly own: readonly Entry[];
} {
  if (!Array.isArray(setting)) return { severity: setting, own: [] };
  const [severity, ...own] = setting;
  return { severity, own };
}

const isOff = <Entry>(setting: Setting<Entry>): boolean => OFF.has(read(setting).severity);

function withGuard<Entry>(
  setting: Setting<Entry>,
  { entries, nameOf }: Guard<Entry>,
): Setting<Entry> {
  const { severity, own } = read(setting);
  if (OFF.has(severity)) return setting;
  const named = new Set(own.map(nameOf));
  return [severity, ...entries.filter((entry) => !named.has(nameOf(entry))), ...own];
}

function withoutGuard<Entry>(
  setting: Setting<Entry>,
  { entries, nameOf }: Guard<Entry>,
): Setting<Entry> {
  const { severity, own } = read(setting);
  const guarded = new Set(entries.map(nameOf));
  const rest = own.filter((entry) => !guarded.has(nameOf(entry)));
  return rest.length === 0 ? "off" : [severity, ...rest];
}

function oneByOne(setting: Setting<Import>): Setting<Import> {
  const { severity, own } = read(setting);
  const entries = own.flatMap((entry): readonly Import[] => {
    if (typeof entry === "string" || "name" in entry) return [entry];
    const { paths = [], patterns = [] } = entry;
    return patterns.length === 0 ? paths : [...paths, { patterns }];
  });
  return [severity, ...entries];
}

function guardedOverride(
  override: Override,
  guard: { readonly properties: boolean; readonly imports: boolean },
): readonly Override[] {
  const {
    files,
    excludeFiles = [],
    rules: { "no-restricted-properties": ownProperties, "no-restricted-imports": ownImports } = {},
  } = override;
  const rules: Rules = {
    ...(guard.properties && ownProperties !== undefined
      ? { "no-restricted-properties": withGuard(ownProperties, PROPERTIES) }
      : {}),
    ...(guard.imports && ownImports !== undefined
      ? { "no-restricted-imports": withGuard(oneByOne(ownImports), IMPORTS) }
      : {}),
  };
  if (Object.keys(rules).length === 0) return [override];
  return [override, { files, excludeFiles: [...excludeFiles, ENV_MODULE], rules }];
}

/**
 * Adds what keeps `process` inside the env Module to the entries a repo sets for the same rules, where
 * a plain merge would drop it. A repo's entry of the same name wins, and `off` in `rules` drops it all.
 */
export function guardProcess(
  rules: Rules,
  overrides: readonly Override[],
): { readonly rules: Rules; readonly overrides: readonly Override[] } {
  const properties = rules["no-restricted-properties"] ?? "error";
  const imports = oneByOne(rules["no-restricted-imports"] ?? "error");
  const guard = { properties: !isOff(properties), imports: !isOff(imports) };
  return {
    rules: {
      ...rules,
      "no-restricted-properties": withGuard(properties, PROPERTIES),
      "no-restricted-imports": withGuard(imports, IMPORTS),
    },
    overrides: [
      {
        files: [ENV_MODULE],
        rules: {
          "no-restricted-properties": withoutGuard(properties, PROPERTIES),
          "no-restricted-imports": withoutGuard(imports, IMPORTS),
        },
      },
      ...overrides.flatMap((override) => guardedOverride(override, guard)),
    ],
  };
}
