import { join } from "node:path";

import { describe, expect, it } from "vitest";
import { z } from "zod";

import { type Files, start, tempRepo } from "./support/temp-repo.ts";

const CONFIG = join(import.meta.dirname, "..", "src", "modules", "oxlint-config", "index.ts");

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
    .diagnostics.map(({ filename, code, message }) => `${filename} ${code ?? message}`)
    .toSorted();
}

const MODULES = {
  "src/modules/a/index.ts": 'export { impl } from "./lib/impl.ts";\n',
  "src/modules/a/lib/impl.ts": "export const impl = 1;\nexport type Impl = number;\n",
  "src/modules/a/tests/fixture.ts": "export const fixture = 1;\n",
  "src/modules/b/index.ts": "export const b = 1;\n",
  "src/modules/b/tests/fixture.ts": "export const fixture = 1;\n",
};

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
        "src/modules/env/index.ts":
          'import { env as raw } from "node:process";\nexport const env = { ...raw, ...process.env };\n',
      },
      reports: [
        "src/x.ts node(no-process-env)",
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

describe("Module boundaries", () => {
  it.each([
    { from: "src/x.ts", to: "./modules/a/index.ts", allowed: true },
    { from: "src/x.ts", to: "./modules/a/lib/impl.ts", allowed: false },
    { from: "src/x.ts", to: "./modules/a/lib/impl", allowed: false },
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
    const repo = lintRepo({ ...MODULES, [from]: `export * from "${to}";\n` });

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
          { files: ["src/modules/env/**"], rules: { "node/no-process-env": "error" } },
        ],
      }`,
    );

    expect(await lint(repo)).toEqual([
      "src/modules/env/index.ts node(no-process-env)",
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
      rule: "node/no-process-env",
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
