import { describe, expect, it } from "vitest";

import { packageJson, runBin, tempDir, tempRepo, writeFiles } from "./support/temp-repo.ts";

const OXLINT_CONFIG = JSON.stringify({
  categories: { correctness: "off" },
  rules: { "no-debugger": "error", "no-console": "warn" },
});

const failuresOf = (stdout: string): string => {
  const start = stdout.indexOf("\nFailures:\n");
  return start === -1 ? "" : stdout.slice(start + 1).trimEnd();
};

describe("a failed Oxlint step", () => {
  it.each(["oxlint", "oxlint --format=agent src", "oxlint -f unix src"])(
    "lists each error's file, line and rule for `%s`",
    async (lint) => {
      const repo = tempRepo({
        "package.json": packageJson({ lint }),
        ".oxlintrc.json": OXLINT_CONFIG,
        "src/b.ts": "const x = ;\n",
        "src/a.ts": "console.log(1);\n\ndebugger;\ndebugger;\n",
      });

      const { code, stdout } = await runBin("repo-check", ["lint"], repo);

      expect(failuresOf(stdout)).toBe(
        [
          "Failures:",
          "  lint",
          "    src/a.ts:3 eslint(no-debugger)",
          "    src/a.ts:4 eslint(no-debugger)",
          "    src/b.ts:1 Unexpected token",
          "",
          "RESULT: FAIL (lint)",
        ].join("\n"),
      );
      expect(code).toBe(1);
    },
  );

  it("lists the warnings when they are what failed it", async () => {
    const repo = tempRepo({
      "package.json": packageJson({ lint: "oxlint --max-warnings=0" }),
      ".oxlintrc.json": OXLINT_CONFIG,
      "src/a.ts": "console.log(1);\n",
    });

    const { stdout } = await runBin("repo-check", ["lint"], repo);

    expect(failuresOf(stdout)).toContain("    src/a.ts:1 eslint(no-console)\n");
  });

  it("lists the first 20 and counts the rest", async () => {
    const repo = tempRepo({
      "package.json": packageJson({ lint: "oxlint" }),
      ".oxlintrc.json": OXLINT_CONFIG,
      "a.ts": "debugger;\n".repeat(23),
    });

    const { stdout } = await runBin("repo-check", ["lint"], repo);

    expect(failuresOf(stdout)).toContain("    a.ts:20 eslint(no-debugger)\n    …and 3 more\n");
  });

  it("points at the output above when Oxlint gives no report", async () => {
    const repo = tempRepo({
      "package.json": packageJson({ lint: "oxlint" }),
      ".oxlintrc.json": "{ not json",
    });

    const { code, stdout } = await runBin("repo-check", ["lint"], repo);

    expect(failuresOf(stdout)).toMatch(/ {2}lint\n {4}.*output above shows what failed/u);
    expect(code).toBe(1);
  });
});

describe("a failed Vitest step", () => {
  const tests = {
    "src/a.test.ts": [
      'import { describe, expect, it } from "vitest";',
      'describe("sum", () => {',
      '  it("adds", () => expect(1).toBe(2));',
      '  it("passes", () => expect(1).toBe(1));',
      "});",
    ].join("\n"),
    "src/b.test.ts": 'throw new Error("cannot load");\n',
  };

  it("lists each failed test and each file that did not load", async () => {
    const repo = tempRepo({
      "package.json": packageJson({ test: "vitest run" }),
      ...tests,
    });

    const { code, stdout } = await runBin("repo-check", ["test"], repo);

    expect(failuresOf(stdout)).toBe(
      [
        "Failures:",
        "  test",
        "    src/a.test.ts > sum > adds",
        "    src/b.test.ts: cannot load",
        "",
        "RESULT: FAIL (test)",
      ].join("\n"),
    );
    expect(code).toBe(1);
  });

  it("keeps a reporter the script names, and the default ones otherwise", async () => {
    const repo = tempRepo({
      "package.json": packageJson({ test: "vitest run", tap: "vitest run --reporter=tap" }),
      ...tests,
    });

    const { stdout } = await runBin("repo-check", ["test", "tap"], repo, {
      env: { GITHUB_ACTIONS: "true", NO_COLOR: "1" },
    });
    const [byDefault = "", byTap = ""] = stdout.split("\n> tap\n");

    expect(byDefault).toContain("Test Files  2 failed");
    expect(byDefault).toContain("::error");
    expect(byTap).toContain("TAP version 13");
    expect(byTap).not.toContain("Test Files");
    expect(failuresOf(stdout)).toContain("  tap\n    src/a.test.ts > sum > adds\n");
  });

  it("still runs the other steps when Vitest is not installed", async () => {
    const repo = tempDir();
    writeFiles(repo, {
      "package.json": packageJson({ test: "vitest run", other: "echo other ran" }),
    });

    const { stdout } = await runBin("repo-check", ["test", "other"], repo);

    expect(stdout).toContain("other ran");
    expect(failuresOf(stdout)).toMatch(/ {2}test\n {4}.*Cannot find module 'vitest\/config'/u);
    expect(stdout.trimEnd()).toMatch(/RESULT: FAIL \(test\)$/u);
  });

  it("runs a script that writes its own report unchanged", async () => {
    const repo = tempRepo({
      "package.json": packageJson({
        test: "vitest run --reporter=json --outputFile=own.json",
      }),
      "src/a.test.ts": 'import { it } from "vitest";\nit("passes", () => {});\n',
    });

    const { code } = await runBin("repo-check", ["test"], repo);

    expect(code).toBe(0);
  });
});

it("lists nothing for other tools, nor for a script of several commands", async () => {
  const repo = tempRepo({
    "package.json": packageJson({
      types: "exit 1",
      both: "oxlint --version && exit 1",
      after: "vitest --version && node only-without-arguments.mjs",
    }),
    "only-without-arguments.mjs": "process.exit(process.argv.length === 2 ? 1 : 0);\n",
  });

  const { stdout } = await runBin("repo-check", ["types", "both", "after"], repo);

  expect(failuresOf(stdout)).toBe("");
  expect(stdout.trimEnd()).toMatch(/RESULT: FAIL \(types, both, after\)$/u);
});
