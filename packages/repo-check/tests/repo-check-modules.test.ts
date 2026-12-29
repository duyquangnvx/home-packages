import { mkdirSync, symlinkSync } from "node:fs";
import { join } from "node:path";

import { expect, it } from "vitest";

import { type Files, type Finished, gitRepo, runBin } from "./support/temp-repo.ts";

const ONE_WAY = {
  "src/modules/a/one.ts": 'import { two } from "../b/two.ts";\n\nexport const one = two;\n',
  "src/modules/a/three.ts": "export const three = 3;\n",
  "src/modules/b/two.ts": "export const two = 2;\n",
};
const CYCLE = {
  ...ONE_WAY,
  "src/modules/b/four.ts": 'import { three } from "../a/three.ts";\n\nexport const four = three;\n',
};

const modules = (files: Files, ...args: readonly string[]): Promise<Finished> =>
  runBin("repo-check-modules", args, gitRepo(files));

it("names each step of a cycle between Modules that no two files share, once", async () => {
  const { code, stdout, stderr } = await modules(CYCLE);

  expect(stderr).toBe("");
  expect(code).toBe(1);
  expect(stdout).toContain(
    [
      "src/modules/a -> src/modules/b -> src/modules/a",
      "  src/modules/a/one.ts imports src/modules/b/two.ts",
      "  src/modules/b/four.ts imports src/modules/a/three.ts",
      "",
    ].join("\n"),
  );
  expect(stdout.match(/ -> /gu)).toHaveLength(2);
});

it("sees every form of import that is left at run time", async () => {
  const forms = {
    "private/lib/deep.ts": 'import "../../private-base/base.ts";\n',
    "dynamic/index.ts": 'export const load = () => import("../dynamic-base/base.ts");\n',
    "reexport/index.ts": 'export { base } from "../reexport-base/base.ts";\n',
    "emitted/index.ts": 'export { base } from "../emitted-base/base.js";\n',
    "view/index.tsx":
      'import { base } from "../view-base/base.ts";\n\nexport const View = () => <b>{base}</b>;\n',
  };
  const names = Object.keys(forms).map((file) => file.split("/")[0] ?? "");
  const files = [
    ...Object.entries(forms).map(([file, code]) => [`src/modules/${file}`, code] as const),
    ...names.flatMap((name) => [
      [`src/modules/${name}/start.ts`, "export const start = 1;\n"] as const,
      [`src/modules/${name}-base/base.ts`, "export const base = 1;\n"] as const,
      [`src/modules/${name}-base/back.ts`, `import "../${name}/start.ts";\n`] as const,
    ]),
  ];
  const { code, stdout } = await modules(Object.fromEntries(files));

  expect(code).toBe(1);
  for (const file of Object.keys(forms)) {
    const name = file.split("/")[0] ?? "";
    expect(stdout).toContain(`  src/modules/${file} imports src/modules/${name}-base/base.ts\n`);
  }
});

it("names the shortest of the cycles that share a Module, and counts the rest", async () => {
  const { code, stdout } = await modules({
    "src/modules/a/index.ts": 'import "../b/index.ts";\n',
    "src/modules/b/index.ts": 'import "../c/index.ts";\n',
    "src/modules/c/index.ts": 'import "../a/index.ts";\nimport "../d/index.ts";\n',
    "src/modules/d/index.ts": 'import "../c/index.ts";\n',
    "src/modules/x/index.ts": 'import "../y/index.ts";\n',
    "src/modules/y/index.ts": 'import "../x/index.ts";\n',
  });

  expect(code).toBe(1);
  expect(stdout).toContain(
    [
      "src/modules/c -> src/modules/d -> src/modules/c",
      "  src/modules/c/index.ts imports src/modules/d/index.ts",
      "  src/modules/d/index.ts imports src/modules/c/index.ts",
      "  and at least 1 more between src/modules/a, src/modules/b, src/modules/c, src/modules/d",
      "",
    ].join("\n"),
  );
  expect(
    stdout
      .split("\n")
      .filter((line) => line.includes(" -> "))
      .toSorted(),
  ).toEqual([
    "src/modules/c -> src/modules/d -> src/modules/c",
    "src/modules/x -> src/modules/y -> src/modules/x",
  ]);
  expect(stdout.match(/at least/gu)).toHaveLength(1);
});

it("leaves types, tests, canaries and a Module's own folders alone", async () => {
  const files = {
    ...ONE_WAY,
    "src/modules/a/index.ts": 'export { inner } from "./lib/inner.ts";\n',
    "src/modules/a/lib/inner.ts": 'export { three as inner } from "../three.ts";\n',
    "src/modules/b/type.ts":
      'import type { three } from "../a/three.ts";\n\nexport type Type = typeof three;\n',
    "src/modules/b/inline-type.ts":
      'import { type three } from "../a/three.ts";\n\nexport type Inline = typeof three;\n',
    "src/modules/b/tests/two.test.ts": 'import "../../a/three.ts";\n',
    "src/modules/b/two.test.ts": 'import "../a/three.ts";\n',
    "lint/canary/src/modules/a/index.ts": 'import "../b/index.ts";\n',
    "lint/canary/src/modules/b/index.ts": 'import "../a/index.ts";\n',
  };

  expect(await modules(files)).toEqual({ code: 0, stdout: "", stderr: "" });
});

it("keeps the Modules of two packages apart, though they have the same names", async () => {
  const { code, stdout } = await modules({
    "packages/core/src/modules/a/index.ts": 'import "../b/index.ts";\n',
    "packages/core/src/modules/b/index.ts": "export const b = 1;\n",
    "apps/web/src/modules/a/index.ts": "export const a = 1;\n",
    "apps/web/src/modules/b/index.ts": 'import "../a/index.ts";\n',
    "apps/docs/src/modules/a/index.ts": 'import "../b/index.ts";\n',
    "apps/docs/src/modules/b/index.ts": 'import "../a/index.ts";\n',
  });

  expect(code).toBe(1);
  expect(stdout.split("\n").filter((line) => line.includes(" -> "))).toEqual([
    "apps/docs/src/modules/a -> apps/docs/src/modules/b -> apps/docs/src/modules/a",
  ]);
});

it("names the Module, not its private folder, when a cycle enters through it", async () => {
  const { code, stdout } = await modules({
    "src/modules/a/index.ts": 'import "../b/lib/impl.ts";\n',
    "src/modules/b/index.ts": 'import "../a/index.ts";\n',
    "src/modules/b/lib/impl.ts": "export const impl = 1;\n",
  });

  expect(code).toBe(1);
  expect(stdout.split("\n").filter((line) => line.includes(" -> "))).toEqual([
    "src/modules/a -> src/modules/b -> src/modules/a",
  ]);
  expect(stdout).toContain("  src/modules/a/index.ts imports src/modules/b/lib/impl.ts\n");
});

it("follows a package of the workspace by its name, through its exports", async () => {
  const repo = gitRepo({
    "packages/x/package.json":
      '{ "name": "@w/x", "type": "module", "exports": { ".": "./src/modules/a/three.ts" } }',
    "packages/x/src/modules/a/one.ts": 'import "@w/y/c";\n',
    "packages/x/src/modules/a/three.ts": "export const three = 3;\n",
    "packages/y/package.json":
      '{ "name": "@w/y", "type": "module", "exports": { "./c": { "import": "./src/modules/c/index.ts" } } }',
    "packages/y/src/modules/c/index.ts": 'import "@w/x";\n',
  });
  for (const [from, to] of [
    ["x", "y"],
    ["y", "x"],
  ] as const) {
    const scope = join(repo, "packages", from, "node_modules", "@w");
    mkdirSync(scope, { recursive: true });
    symlinkSync(join(repo, "packages", to), join(scope, to), "junction");
  }

  const { code, stdout } = await runBin("repo-check-modules", [], repo);

  expect(code).toBe(1);
  expect(stdout).toContain(
    "packages/x/src/modules/a -> packages/y/src/modules/c -> packages/x/src/modules/a\n",
  );
});

it("leaves out a file git ignores, which another checkout does not have", async () => {
  expect(await modules({ ...CYCLE, ".gitignore": "node_modules\nfour.ts\n" })).toEqual({
    code: 0,
    stdout: "",
    stderr: "",
  });
});

it("lists three imports of a step and counts the rest", async () => {
  const importers = Object.fromEntries(
    ["five", "six", "seven", "eight"].map((name) => [
      `src/modules/a/${name}.ts`,
      'import "../b/two.ts";\n',
    ]),
  );
  const { stdout } = await modules({ ...CYCLE, ...importers });

  expect(stdout.match(/imports src\/modules\/b\/two\.ts/gu)).toHaveLength(3);
  expect(stdout).toContain("  and 2 more from src/modules/a to src/modules/b\n");
});

it.each([
  { what: "no file is in a Module", files: { "src/modules/main.ts": "export const a = 1;\n" } },
  { what: "only tests are", files: { "src/modules/a/tests/a.test.ts": "export const a = 1;\n" } },
])("fails when $what, so that nothing passes unchecked", async ({ files }) => {
  const { code, stderr } = await modules(files);

  expect(code).toBe(2);
  expect(stderr).toContain("found none, so it checked nothing");
});

it("refuses an argument", async () => {
  const { code, stderr } = await modules(ONE_WAY, "src");

  expect(code).toBe(2);
  expect(stderr).toContain("usage: repo-check-modules");
});
