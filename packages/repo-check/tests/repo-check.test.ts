import { expect, it } from "vitest";

import { packageJson, runBin, tempRepo } from "./support/temp-repo.ts";

const printing = (text: string, code = 0): string =>
  `node -e "console.log('${text}'); process.exit(${code})"`;
const lastLine = (text: string): string | undefined => text.trimEnd().split("\n").at(-1);

it("runs every step in order, even after a failure, and names the failed ones last", async () => {
  const repo = tempRepo({
    "package.json": packageJson({
      one: printing("first"),
      two: printing("second", 3),
      three: printing("third"),
      four: "exit 1",
    }),
  });

  const { code, stdout } = await runBin("repo-check", ["one", "two", "three", "four"], repo);

  expect(stdout).toMatch(/> one\nfirst\n\n> two\nsecond\n\n> three\nthird\n\n> four\n/u);
  expect(lastLine(stdout)).toBe("RESULT: FAIL (two, four)");
  expect(code).toBe(1);
});

it("passes when every step passes", async () => {
  const repo = tempRepo({ "package.json": packageJson({ "a:b": "echo fine" }) });

  const { code, stdout } = await runBin("repo-check", ["a:b"], repo);

  expect(lastLine(stdout)).toBe("RESULT: PASS");
  expect(code).toBe(0);
});

it.each([
  { name: "no step", args: [], says: "expected at least one step" },
  { name: "a step that is not a package script", args: ["one", "lnt"], says: "lnt" },
])("refuses $name before anything runs", async ({ args, says }) => {
  const repo = tempRepo({ "package.json": packageJson({ one: "echo first" }) });

  const { code, stdout, stderr } = await runBin("repo-check", args, repo);

  expect(stdout).toBe("");
  expect(stderr).toContain(says);
  expect(stderr).toContain("one");
  expect(code).toBe(2);
});

it("refuses a folder without a package.json", async () => {
  const { code, stderr } = await runBin("repo-check", ["one"], tempRepo({}));

  expect(stderr).toMatch(/expected a package\.json in/u);
  expect(code).toBe(2);
});

it.each([
  { name: "is not JSON", manifest: "{ not json", says: /expected .*package\.json to be JSON/u },
  {
    name: "has scripts of the wrong type",
    manifest: '{ "scripts": { "lint": 1 } }',
    says: /expected .*package\.json to match its schema: scripts\.lint: /u,
  },
])("names the package.json that $name", async ({ manifest, says }) => {
  const { code, stderr } = await runBin(
    "repo-check",
    ["lint"],
    tempRepo({ "package.json": manifest }),
  );

  expect(stderr).toMatch(says);
  expect(code).toBe(1);
});
