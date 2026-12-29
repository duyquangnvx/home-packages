import { execFileSync, execSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, beforeAll, expect, it } from "vitest";
import { z } from "zod";

import {
  type Files,
  type Finished,
  packageJson,
  start,
  tempDir,
  writeFiles,
} from "../support/temp-repo.ts";

const PACKAGE = join(import.meta.dirname, "..", "..");
const KNIP = "knip@6.56.2";
const TYPESCRIPT_WITHOUT_API = "typescript@7.0.2";
const VITE_PLUS = "vite-plus@1.11.1";

const OPTIONS = `{
  policies: [
    {
      from: { element: { type: "module", captured: { name: "a" } } },
      disallow: { to: { element: { type: "module", captured: { name: "b" } } } },
      message: "a may not import b",
    },
  ],
  rules: { "no-console": "off" },
  overrides: [
    { files: ["**/*.config.ts"], rules: { "import/no-default-export": "off" } },
    { files: ["src/**"], rules: { "no-restricted-imports": ["error", "node:fs"] } },
  ],
}`;

const REPO = {
  ".gitignore": "node_modules\n",
  "tsconfig.json": JSON.stringify({
    compilerOptions: {
      target: "es2024",
      module: "nodenext",
      strict: true,
      noEmit: true,
      types: ["node"],
      allowImportingTsExtensions: true,
      exactOptionalPropertyTypes: true,
    },
    include: ["src", "*.ts"],
  }),
  "knip.json": '{ "entry": ["src/modules/*/index.ts"] }',
  "src/modules/a/index.ts": "export const a = 1;\n",
  "src/modules/b/index.ts": "export const b = 1;\n",
};
const MISTAKES = { "src/modules/a/index.ts": 'export { b as a } from "../b/index.js";\n' };

const versionsSchema = z.object({ devDependencies: z.record(z.string(), z.string()) });

let packed = "";
let tarball = "";
let storeDir = "";

const versionOf = (name: string): string => {
  const { devDependencies } = versionsSchema.parse(
    JSON.parse(readFileSync(join(PACKAGE, "package.json"), "utf8")),
  );
  return `${name}@${devDependencies[name] ?? "missing"}`;
};

const runPnpm = (repo: string, ...args: readonly string[]): Promise<Finished> =>
  start("pnpm", args, repo).finished;

async function install(files: Files, ...packages: readonly string[]): Promise<string> {
  const repo = tempDir();
  writeFiles(repo, { ...REPO, ...files });
  execFileSync("git", ["init", "-q"], { cwd: repo });
  const { code, stdout, stderr } = await runPnpm(
    repo,
    "add",
    "--save-dev",
    `--store-dir=${storeDir}`,
    tarball,
    ...packages,
  );
  if (code !== 0) throw new Error(`Expected the tarball to install, got:\n${stdout}${stderr}`);
  return repo;
}

beforeAll(() => {
  const options = { cwd: PACKAGE, encoding: "utf8" } as const;
  packed = mkdtempSync(join(tmpdir(), "repo-check-pack-"));
  storeDir = execSync("pnpm store path", options).trim();
  execSync(`pnpm pack --pack-destination "${packed}"`, options);
  tarball = join(packed, readdirSync(packed)[0] ?? "");
});

afterAll(() => rmSync(packed, { recursive: true, force: true }));

it("runs repo-check, with a config that TypeScript, Oxlint and Knip accept", async () => {
  const repo = await install(
    {
      "package.json": packageJson({
        check: "repo-check typecheck lint modules knip",
        knip: "knip",
        typecheck: "repo-check-types",
        lint: "oxlint",
        modules: "repo-check-modules",
      }),
      "oxlint.config.ts": `import { oxlintConfig } from "@duyquangnvx/repo-check/oxlint";\n\nexport default oxlintConfig(${OPTIONS});\n`,
    },
    KNIP,
    versionOf("oxlint"),
    versionOf("oxlint-tsgolint"),
    versionOf("typescript"),
    versionOf("@types/node"),
  );

  const clean = await runPnpm(repo, "run", "check");
  expect(clean.stdout.trimEnd()).toMatch(/RESULT: PASS$/u);
  expect(clean.code).toBe(0);

  writeFiles(repo, MISTAKES);
  const broken = await runPnpm(repo, "run", "check");
  expect(broken.stdout).toContain(
    "Failures:\n  lint\n    src/modules/a/index.ts:1 repo-check(real-file-name)\n    src/modules/a/index.ts:1 boundaries(dependencies)\n\nRESULT: FAIL (lint)\n",
  );
  expect(broken.code).toBe(1);

  const stop = await start("pnpm", ["exec", "repo-check-stop"], repo, {
    input: "{}",
  }).finished;
  expect(stop.stderr).toContain("session_id");

  writeFiles(repo, { "src/modules/b/back.ts": 'export { a as back } from "../a/index.ts";\n' });
  const cycle = await runPnpm(repo, "run", "modules");
  expect(cycle.stdout).toContain("src/modules/a -> src/modules/b -> src/modules/a\n");
  expect(cycle.code).toBe(1);

  await runPnpm(repo, "add", "--save-dev", `--store-dir=${storeDir}`, TYPESCRIPT_WITHOUT_API);
  const unchecked = await runPnpm(repo, "run", "modules");
  expect(unchecked.stderr).toContain(
    "finds no typescript that it can use here, so it checked nothing",
  );
  expect(unchecked.code).toBe(2);
});

it("gives the same config to Vite+ under lint in vite.config.ts", async () => {
  const repo = await install(
    {
      "package.json": packageJson({ typecheck: "tsc", lint: "vp lint" }),
      "vite.config.ts": `import { oxlintConfig } from "@duyquangnvx/repo-check/oxlint";\nimport { defineConfig } from "vite-plus";\n\nexport default defineConfig({ lint: oxlintConfig(${OPTIONS}) });\n`,
    },
    VITE_PLUS,
    versionOf("typescript"),
    versionOf("@types/node"),
  );

  expect(await runPnpm(repo, "run", "typecheck")).toMatchObject({ code: 0 });
  expect(await runPnpm(repo, "run", "lint")).toMatchObject({ code: 0 });

  writeFiles(repo, MISTAKES);
  const broken = await runPnpm(repo, "run", "lint");
  expect(broken.stdout).toContain("a may not import b");
  expect(broken.code).toBe(1);
});
