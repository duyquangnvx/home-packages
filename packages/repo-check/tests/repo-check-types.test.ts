import { execFileSync } from "node:child_process";

import { expect, it } from "vitest";

import { type Files, type Finished, runBin, tempRepo } from "./support/temp-repo.ts";

const tsconfig = (include: readonly string[], extra: Readonly<Record<string, unknown>> = {}) =>
  JSON.stringify({
    compilerOptions: { module: "nodenext", strict: true, types: [] },
    include,
    ...extra,
  });

const TYPE_ERROR = 'export const wrong: number = "text";\n';
const WORKSPACE = {
  "package.json": '{ "type": "module" }',
  "tsconfig.json": tsconfig(["packages/**/*"]),
  "packages/core/src/index.ts": "export const core = 1;\n",
  "apps/web/tsconfig.json": tsconfig(["src"]),
  "apps/web/src/main.ts": "export const web = 1;\n",
};
const BOTH = ["tsconfig.json", "apps/web/tsconfig.json"];

function gitRepo(files: Files): string {
  const repo = tempRepo(files);
  execFileSync("git", ["init", "-q"], { cwd: repo });
  return repo;
}

const types = (files: Files, ...args: readonly string[]): Promise<Finished> =>
  runBin("repo-check-types", args, gitRepo(files));

it("passes in silence when the tsconfigs it is given read every file", async () => {
  expect(await types(WORKSPACE, ...BOTH)).toEqual({ code: 0, stdout: "", stderr: "" });
});

it("reads tsconfig.json when it is given none", async () => {
  const { "apps/web/tsconfig.json": _config, "apps/web/src/main.ts": _main, ...core } = WORKSPACE;

  expect(await types(core)).toMatchObject({ code: 0, stdout: "" });
});

it("shows the type errors of every tsconfig, each with its path from the repo's root", async () => {
  const { code, stdout } = await types(
    { ...WORKSPACE, "packages/core/src/a.ts": TYPE_ERROR, "apps/web/src/b.ts": TYPE_ERROR },
    ...BOTH,
  );

  expect(code).toBe(1);
  expect(stdout).toContain("packages/core/src/a.ts(1,14): error TS2322");
  expect(stdout).toContain("apps/web/src/b.ts(1,14): error TS2322");
});

it("fails on a file no tsconfig reads, though it holds no error", async () => {
  const { code, stdout } = await types(WORKSPACE, "tsconfig.json");

  expect(code).toBe(1);
  expect(stdout).toMatch(/^apps\/web\/src\/main\.ts: no tsconfig /u);
});

it("fails when an include matches the packages but none of their files", async () => {
  const { code, stdout } = await types({
    "package.json": '{ "type": "module" }',
    "tsconfig.json": tsconfig(["packages/*", "*.ts"]),
    "root.ts": "export const root = 1;\n",
    "packages/core/src/index.ts": TYPE_ERROR,
  });

  expect(code).toBe(1);
  expect(stdout).toContain("packages/core/src/index.ts: no tsconfig ");
});

it("leaves out files git ignores and the ones named with --except", async () => {
  const files = {
    ...WORKSPACE,
    ".gitignore": "node_modules\ndist\n",
    "dist/index.d.ts": "export declare const built: 1;\n",
    "examples/one/src/index.ts": TYPE_ERROR,
  };

  expect(await types(files, "--except=examples/**", ...BOTH)).toMatchObject({
    code: 0,
    stdout: "",
  });
  expect(await types(files, ...BOTH)).toMatchObject({ code: 1 });
});

it("fails when a tsconfig it is given does not exist", async () => {
  const { code, stdout } = await types(WORKSPACE, ...BOTH, "apps/gone/tsconfig.json");

  expect(code).toBe(1);
  expect(stdout).toContain("apps/gone/tsconfig.json");
});

it("refuses an option it does not have", async () => {
  const { code, stderr } = await types(WORKSPACE, "--exclude=apps");

  expect(code).toBe(2);
  expect(stderr).toContain("--exclude=apps");
  expect(stderr).toContain("usage: repo-check-types");
});
