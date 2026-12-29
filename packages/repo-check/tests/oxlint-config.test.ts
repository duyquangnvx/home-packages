import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { describe, expect, it } from "vitest";
import { z } from "zod";

import { oxlintConfig } from "../src/modules/oxlint-config/index.ts";
import { type Files, start, tempRepo } from "./support/temp-repo.ts";

const CONFIG = pathToFileURL(
  join(import.meta.dirname, "..", "src", "modules", "oxlint-config", "index.ts"),
).href;

const reportSchema = z.object({
  diagnostics: z.array(
    z.object({ code: z.string().optional(), message: z.string(), filename: z.string() }),
  ),
});

function lintRepo(files: Files, options = "{}"): string {
  return tempRepo({
    ".gitignore": "node_modules\noxlint.config.ts\n",
    "package.json": '{ "type": "module" }',
    "tsconfig.json": JSON.stringify({
      compilerOptions: {
        module: "nodenext",
        strict: true,
        noEmit: true,
        types: ["node"],
        allowImportingTsExtensions: true,
      },
    }),
    "oxlint.config.ts": `import { oxlintConfig } from ${JSON.stringify(CONFIG)};\nexport default oxlintConfig(${options});\n`,
    ...files,
  });
}

async function lint(repo: string, ...args: readonly string[]): Promise<readonly string[]> {
  const oxlint = join(repo, "node_modules", "oxlint", "bin", "oxlint");
  const { finished } = start(process.execPath, [oxlint, "--format=json", ...args], repo);
  const { stdout, stderr } = await finished;
  if (!stdout.startsWith("{")) throw new Error(`Expected a JSON report, got ${stdout}${stderr}`);
  return reportSchema
    .parse(JSON.parse(stdout))
    .diagnostics.map(
      ({ filename, code, message }) => `${filename.replaceAll("\\", "/")} ${code ?? message}`,
    )
    .toSorted();
}

const MODULES = {
  "src/modules/a/index.ts": 'export { impl } from "./lib/impl.ts";\n',
  "src/modules/a/lib/impl.ts": "export const impl = 1;\nexport type Impl = number;\n",
  "src/modules/a/lib/view.tsx": "export const view = 1;\n",
  "src/modules/a/lib/esm.mts": "export const esm = 1;\n",
  "src/modules/a/lib/common.cts": "export const common = 1;\n",
  "src/modules/a/tests/fixture.ts": "export const fixture = 1;\n",
  "src/modules/b/index.ts": "export const b = 1;\n",
  "src/modules/b/tests/fixture.ts": "export const fixture = 1;\n",
};

const UNKNOWN = "declare const unknownValue: any;\n";

const MISTAKES: Readonly<Record<string, string>> = {
  "no-console": "console.log(1);\n",
  "no-empty": 'export function f(): void {\n  try {\n    JSON.parse("1");\n  } catch {}\n}\n',
  "max-lines": `export const n = 1;\n${"\n".repeat(500)}`,
  "no-restricted-imports": 'export { argv } from "node:process";\n',
  "preserve-caught-error":
    'export function f(): void {\n  try {\n    JSON.parse("1");\n  } catch {\n    throw new Error("Expected JSON");\n  }\n}\n',
  "no-restricted-properties": "export const x = process.env.X;\n",
  "import/no-cycle": 'export * from "./back.ts";\n',
  "repo-check/no-comments": "// Adds one.\nexport const x = 1;\n",
  "repo-check/real-file-name": 'export { b } from "./modules/b/index.js";\n',
  "boundaries/dependencies": 'export { impl } from "./modules/a/lib/impl.ts";\n',
  "typescript/ban-ts-comment": "// @ts-expect-error\nexport const n: number = 'x';\n",
  "typescript/no-explicit-any": UNKNOWN,
  "typescript/no-unsafe-assignment": `${UNKNOWN}export const x = unknownValue;\n`,
  "typescript/no-unsafe-member-access": `${UNKNOWN}export const x = String(unknownValue.y);\n`,
  "typescript/no-unsafe-call": `${UNKNOWN}unknownValue();\n`,
  "typescript/no-unsafe-return": `${UNKNOWN}export const f = (): string => unknownValue;\n`,
  "typescript/no-unsafe-argument": `${UNKNOWN}export const x = Math.abs(unknownValue);\n`,
  "typescript/no-unnecessary-type-parameters": "export const f = <T>(x: T): string => String(x);\n",
  "typescript/no-floating-promises":
    "declare function save(): Promise<void>;\nexport function f(): void {\n  save();\n}\n",
  "typescript/switch-exhaustiveness-check":
    'export function f(x: "a" | "b"): void {\n  switch (x) {\n    case "a":\n      break;\n  }\n}\n',
  "typescript/only-throw-error": 'export function f(): void {\n  throw "text";\n}\n',
  "vitest/no-disabled-tests":
    'import { expect, it } from "vitest";\nit.skip("x", () => {\n  expect(1).toBe(1);\n});\n',
  "vitest/no-focused-tests":
    'import { expect, it } from "vitest";\nit.only("x", () => {\n  expect(1).toBe(1);\n});\n',
};

const IN_A_MODULE = new Set(["import/no-cycle"]);

const mistakeFile = (rule: string): string =>
  `src/${IN_A_MODULE.has(rule) ? "modules/b/" : ""}${rule.replace("/", ".")}${rule.startsWith("vitest/") ? ".test" : ""}.ts`;

const codeOf = (rule: string): string => {
  const [plugin, name] = rule.includes("/") ? rule.split("/") : ["eslint", rule];
  return `${plugin}(${name})`;
};

it("reports every base rule that is on", async () => {
  const { rules = {}, overrides = [] } = oxlintConfig();
  const on = [rules, ...overrides.map((override) => override.rules ?? {})]
    .flatMap((each) => Object.entries(each))
    .filter(([, setting]) => setting !== "off");
  const names = [...new Set(on.map(([rule]) => rule))];
  expect(Object.keys(MISTAKES).toSorted()).toEqual(names.toSorted());

  const files = Object.entries(MISTAKES).map(([rule, content]): [string, string] => [
    mistakeFile(rule),
    content,
  ]);
  const reports = await lint(
    lintRepo({
      ...MODULES,
      "src/modules/b/back.ts": 'export * from "./import.no-cycle.ts";\n',
      ...Object.fromEntries(files),
    }),
  );

  const expected = Object.keys(MISTAKES).map((rule) => `${mistakeFile(rule)} ${codeOf(rule)}`);
  expect(reports).toEqual(expect.arrayContaining(expected));
});

it("leaves an exhaustive switch that returns from every case alone", async () => {
  const repo = lintRepo({
    "src/x.ts":
      'export function f(x: "a" | "b"): number {\n  switch (x) {\n    case "a":\n      return 1;\n    case "b":\n      return 2;\n  }\n}\n',
  });

  expect(await lint(repo)).toEqual([]);
});

describe("rules", () => {
  it.each([
    {
      group: "a base rule",
      files: { "src/x.ts": "console.log(1);\n" },
      reports: ["src/x.ts eslint(no-console)"],
    },
    {
      group: "a type-aware rule, without --type-aware",
      files: {
        "src/x.ts":
          "declare function save(): Promise<void>;\nexport function f(): void {\n  save();\n}\n",
      },
      reports: ["src/x.ts typescript(no-floating-promises)"],
    },
    {
      group: "a TypeScript escape hatch",
      files: { "src/x.ts": "export const f = (x: any): number => Number(x);\n" },
      reports: ["src/x.ts typescript(no-explicit-any)"],
    },
    {
      group: "a focused test",
      files: {
        "src/x.test.ts":
          'import { expect, it } from "vitest";\nit.only("x", () => {\n  expect(1).toBe(1);\n});\n',
      },
      reports: ["src/x.test.ts vitest(no-focused-tests)"],
    },
    {
      group: "a file over 500 lines",
      files: {
        "src/x.ts": `export const n = 1;\n${"\n".repeat(500)}`,
        "src/y.ts": `export const n = 1;\n${"\n".repeat(400)}`,
      },
      reports: ["src/x.ts eslint(max-lines)"],
    },
    {
      group: "process.env and the process module outside the env Module",
      files: {
        "src/x.ts": "export const x = process.env.X;\n",
        "src/y.ts": 'export { env } from "node:process";\n',
        "src/z.ts": 'import { env } from "process";\nexport const z = env.Z;\n',
        "src/bracket.ts": 'export const x = process["env"].X;\n',
        "src/destructured.ts": "const { env } = process;\nexport const x = env.X;\n",
        "src/global.ts": "export const x = globalThis.process.env.X;\n",
        "src/global-bracket.ts": 'export const x = globalThis["process"]["env"].X;\n',
        "src/other-member.ts": "export const x = process.platform;\n",
        "src/modules/env/index.ts":
          'import { env as raw } from "node:process";\nexport const env = { ...raw, ...process.env };\n',
      },
      reports: [
        "src/bracket.ts eslint(no-restricted-properties)",
        "src/destructured.ts eslint(no-restricted-properties)",
        "src/global-bracket.ts eslint(no-restricted-properties)",
        "src/global.ts eslint(no-restricted-properties)",
        "src/x.ts eslint(no-restricted-properties)",
        "src/y.ts eslint(no-restricted-imports)",
        "src/z.ts eslint(no-restricted-imports)",
      ],
    },
    {
      group: "a comment, unless the allowlist names it",
      files: {
        "src/x.ts": "// Adds one.\nexport const x = 1;\n",
        "src/y.ts": "// Safari fires focus twice.\nexport const y = 1;\n",
        "lint/allowed-comments.json": JSON.stringify([
          { file: "src/y.ts", comment: "Safari fires focus twice.", reason: "Browser quirk." },
        ]),
      },
      reports: ["src/x.ts repo-check(no-comments)"],
    },
    {
      group: "a comment in a repo without an allowlist",
      files: { "src/x.ts": "// Adds one.\nexport const x = 1;\n" },
      reports: ["src/x.ts repo-check(no-comments)"],
    },
    {
      group: "an import of a TypeScript file by a name no file has",
      files: {
        "src/x.ts": 'export { y } from "./y.js";\n',
        "src/all.ts": 'export * from "./y.js";\n',
        "src/view.ts": 'import { view } from "./lib/view.jsx";\nexport const v = view;\n',
        "src/lazy.ts": 'export const load = async (): Promise<unknown> => import("./y.js");\n',
        "src/template.ts": "export const load = async (): Promise<unknown> => import(`./y.js`);\n",
        "src/y.ts": "export const y = 1;\n",
        "src/lib/view.tsx": "export const view = 1;\n",
        "src/right.ts": 'export { y } from "./y.ts";\n',
        "src/package.ts": 'export { z } from "zod/v4/index.js";\n',
        "src/generated.ts": 'export { real } from "./real.js";\n',
        "src/real.js": "export const real = 1;\n",
        "src/real.d.ts": "export declare const real: number;\n",
      },
      reports: [
        "src/all.ts repo-check(real-file-name)",
        "src/lazy.ts repo-check(real-file-name)",
        "src/template.ts repo-check(real-file-name)",
        "src/view.ts repo-check(real-file-name)",
        "src/x.ts repo-check(real-file-name)",
      ],
    },
    {
      group: "a cycle between Modules",
      files: {
        "src/modules/a/index.ts":
          'import { b } from "../b/index.ts";\nexport const a = (): number => b();\n',
        "src/modules/b/index.ts":
          'import { a } from "../a/index.ts";\nexport const b = (): number => a();\n',
      },
      reports: [
        "src/modules/a/index.ts import(no-cycle)",
        "src/modules/b/index.ts import(no-cycle)",
      ],
    },
    {
      group: "a disable comment nothing needs",
      files: {
        "src/x.ts": "// oxlint-disable-next-line no-console\nexport const x = 1;\n",
      },
      reports: ["src/x.ts Unused oxlint-disable directive (no problems were reported)."],
    },
  ])("report $group", async ({ files, reports }) => {
    expect(await lint(lintRepo(files))).toEqual(reports);
  });
});

it("names the comment allowlist and the field that does not match", async () => {
  const repo = lintRepo({
    "src/x.ts": "export const x = 1;\n",
    "lint/allowed-comments.json": '[{ "file": "src/x.ts", "comment": "Safari." }]',
  });

  expect(await lint(repo, "src/x.ts")).toEqual([
    expect.stringContaining("expected lint/allowed-comments.json to match its schema: 0.reason: "),
  ]);
});

describe("Module boundaries", () => {
  it.each([
    { from: "src/x.ts", to: "./modules/a/index.ts", allowed: true },
    { from: "src/x.ts", to: "./modules/a/lib/impl.ts", allowed: false },
    { from: "src/x.ts", to: "./modules/a/lib/impl", allowed: false },
    { from: "src/x.ts", to: "./modules/a/index.js", allowed: true },
    { from: "src/x.ts", to: "./modules/a/lib/impl.js", allowed: false },
    { from: "src/x.ts", to: "./modules/a/lib/view.js", allowed: false },
    { from: "src/x.ts", to: "./modules/a/lib/view.jsx", allowed: false },
    { from: "src/x.ts", to: "./modules/a/lib/esm.mjs", allowed: false },
    { from: "src/x.ts", to: "./modules/a/lib/common.cjs", allowed: false },
    { from: "src/x.ts", to: "./modules/a/tests/fixture.ts", allowed: false },
    { from: "src/modules/b/lib/x.ts", to: "../../a/index.ts", allowed: true },
    { from: "src/modules/b/lib/x.ts", to: "../../a/lib/impl.ts", allowed: false },
    { from: "src/modules/a/lib/x.ts", to: "./impl.ts", allowed: true },
    { from: "src/modules/a/lib/x.ts", to: "../tests/fixture.ts", allowed: false },
    { from: "src/modules/a/tests/x.test.ts", to: "../index.ts", allowed: true },
    { from: "src/modules/a/tests/x.test.ts", to: "./fixture.ts", allowed: true },
    { from: "src/modules/a/tests/x.test.ts", to: "../lib/impl.ts", allowed: false },
    { from: "src/modules/a/tests/x.test.ts", to: "../../b/tests/fixture.ts", allowed: false },
    { from: "src/modules/a/lib/x.test.ts", to: "./impl.ts", allowed: false },
    { from: "src/modules/a/lib/x.test.tsx", to: "./impl.ts", allowed: false },
  ])("let $from import $to: $allowed", async ({ from, to, allowed }) => {
    const repo = lintRepo(
      { ...MODULES, [from]: `export * from "${to}";\n` },
      '{ rules: { "repo-check/real-file-name": "off" } }',
    );

    const reports = await lint(repo);

    expect(reports).toEqual(allowed ? [] : [`${from} boundaries(dependencies)`]);
    expect(await lint(repo, from)).toEqual(reports);
  });

  it("covers a type-only import", async () => {
    const repo = lintRepo({
      ...MODULES,
      "src/x.ts": 'export type { Impl } from "./modules/a/lib/impl.ts";\n',
    });

    expect(await lint(repo)).toEqual(["src/x.ts boundaries(dependencies)"]);
  });
});

describe("what a repo passes", () => {
  it("applies its policies after the generic ones, over packages too", async () => {
    const repo = lintRepo(
      {
        ...MODULES,
        "src/modules/a/routes.ts": 'export { b } from "../b/index.ts";\n',
        "src/modules/b/zod.ts": 'export { z } from "zod";\n',
        "src/allowed.ts": 'export { impl } from "./modules/a/lib/impl.ts";\n',
      },
      `{ policies: [
        { from: { element: { type: "module", captured: { name: "a" } } }, disallow: { to: { element: { type: "module", captured: { name: "b" } } } } },
        { from: { element: { type: "module", captured: { name: "b" } } }, disallow: { dependency: { source: "zod" } } },
        { allow: { to: { element: { type: "module", fileInternalPath: "lib/impl.ts" } } } },
      ] }`,
    );

    expect(await lint(repo)).toEqual([
      "src/modules/a/routes.ts boundaries(dependencies)",
      "src/modules/b/zod.ts boundaries(dependencies)",
    ]);
  });

  it("lets only its owner import a package, by its name, a subpath or with node:", async () => {
    const repo = lintRepo(
      {
        "src/modules/schema/index.ts": 'export { z } from "zod";\n',
        "src/modules/schema/lib/deep.ts": 'export { z } from "zod/v4";\n',
        "src/modules/b/index.ts": 'export { z } from "zod";\n',
        "src/modules/b/deep.ts": 'export { z } from "zod/v4";\n',
        "src/modules/b/start.ts": 'export { spawn } from "node:child_process";\n',
        "src/modules/b/start-bare.ts": 'export { spawn } from "child_process";\n',
        "src/modules/b/paths.ts": 'export { join } from "node:path";\n',
        "src/allowed.ts": 'export { z } from "zod";\n',
      },
      `{
        owners: { schema: ["zod"], programs: ["child_process"] },
        policies: [{ from: { file: { path: "src/allowed.ts" } }, allow: { dependency: { source: "zod" } } }],
      }`,
    );

    expect(await lint(repo)).toEqual([
      "src/modules/b/deep.ts boundaries(dependencies)",
      "src/modules/b/index.ts boundaries(dependencies)",
      "src/modules/b/start-bare.ts boundaries(dependencies)",
      "src/modules/b/start.ts boundaries(dependencies)",
    ]);
  });

  it("loads its own plugin beside the base ones, and skips the files it ignores", async () => {
    const repo = lintRepo(
      {
        ...MODULES,
        "lint/index.ts": `import type { Plugin, Rule } from "@oxlint/plugins";

const noTodo: Rule = {
  create: (context) => ({
    Identifier(node) {
      if (node.name === "todo") context.report({ node, message: "Finish it." });
    },
  }),
};
const plugin: Plugin = { meta: { name: "local" }, rules: { "no-todo": noTodo } };

export default plugin;
`,
        "src/x.ts": "export const todo = 1;\n",
        "src/y.ts": 'export { impl } from "./modules/a/lib/impl.ts";\n',
        "src/z.ts": "// Adds one.\nexport const z = 1;\n",
        "externals/x.ts": "// Adds one.\nexport const todo = 1;\n",
      },
      `{
        jsPlugins: ["./lint/index.ts"],
        rules: { "local/no-todo": "error" },
        ignorePatterns: ["externals/**"],
      }`,
    );

    expect(await lint(repo)).toEqual([
      "src/x.ts local(no-todo)",
      "src/y.ts boundaries(dependencies)",
      "src/z.ts repo-check(no-comments)",
    ]);
  });

  it("lets its rules and overrides win over the base ones", async () => {
    const repo = lintRepo(
      {
        "src/x.ts": "// Adds one.\nconsole.log(1);\n",
        "src/legacy/y.ts": "// Adds one.\nexport const y = 1;\n",
        "src/modules/env/index.ts": "export const x = process.env.X;\n",
      },
      `{
        rules: { "no-console": "off" },
        overrides: [
          { files: ["src/legacy/**"], rules: { "repo-check/no-comments": "off" } },
          { files: ["src/modules/env/**"], rules: { "no-restricted-properties": ["error", { object: "process", property: "env" }] } },
        ],
      }`,
    );

    expect(await lint(repo)).toEqual([
      "src/modules/env/index.ts eslint(no-restricted-properties)",
      "src/x.ts repo-check(no-comments)",
    ]);
  });
});

describe("a canary, a mistake under a disable comment", () => {
  it.each([
    {
      rule: "boundaries/dependencies",
      file: "lint/canary/src/modules/b/index.ts",
      mistake: 'export { impl } from "../a/lib/impl.ts";',
    },
    { rule: "repo-check/no-comments", file: "lint/canary/x.ts", mistake: "// Adds one." },
    {
      rule: "no-restricted-properties",
      file: "lint/canary/x.ts",
      mistake: "export const x = process.env.X;",
    },
  ])("passes while $rule is on and fails once it is off", async ({ rule, file, mistake }) => {
    const files = {
      "lint/canary/src/modules/a/lib/impl.ts": "export const impl = 1;\n",
      [file]: `// oxlint-disable-next-line ${rule}\n${mistake}\nexport const canary = 1;\n`,
    };

    expect(await lint(lintRepo(files))).toEqual([]);
    expect(await lint(lintRepo(files, `{ rules: { "${rule}": "off" } }`))).toEqual([
      `${file} Unused oxlint-disable directive (no problems were reported).`,
    ]);
  });
});

it("does not report an alias of process, a known gap a later Oxlint may close", async () => {
  const code = "const p = process;\nexport const x = p.env.X;\n";

  expect(await lint(lintRepo({ "src/x.ts": code }))).toEqual([]);
});
