import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { expect, it } from "vitest";

const ROOT = join(import.meta.dirname, "..");
const GENERATED_FROM_CHANGESETS = /^packages\/[^/]+\/CHANGELOG\.md$/u;
const PUBLIC_REPOS = new Set(["home-packages", "workflows"]);
const OWNED_REPO = /(?<![@\w-])duyquangnvx\/(?<repo>[\w-]+)/gu;
const MACHINE_PATH =
  /(?<![\w.-])(?:\/(?:Users|home|Volumes)\/\w[^\s"'`)]*|[A-Z]:\\+Users\\+\w+)|~\/\.agents\/\w+/gu;

const privateNamesIn = (text: string): readonly string[] => [
  ...[...text.matchAll(OWNED_REPO)]
    .filter(({ groups }) => !PUBLIC_REPOS.has(groups?.["repo"] ?? ""))
    .map(([name]) => name),
  ...[...text.matchAll(MACHINE_PATH)].map(([path]) => path),
];

const path = (...parts: readonly string[]): string => parts.join("/");

it.each([
  { text: path("", "Users", "someone", "dev"), found: true },
  { text: path("", "home", "someone"), found: true },
  { text: path("", "Volumes", "DISK", "dev"), found: true },
  { text: ["C:", "Users", "someone"].join("\\"), found: true },
  { text: path("~", ".agents", "home"), found: true },
  { text: path("https://github.com", "duyquangnvx", "another"), found: true },
  { text: path("https://github.com", "duyquangnvx", "workflows#conventions"), found: false },
  { text: path("https://github.com", "duyquangnvx", "home-packages.git"), found: false },
  { text: path("@duyquangnvx", "repo-check"), found: false },
  { text: path("https://example.com", "home", "page"), found: false },
])("finds a private name in $text: $found", ({ text, found }) => {
  expect(privateNamesIn(`See ${text}.`)).toHaveLength(found ? 1 : 0);
});

it("names no private repo and no path of one machine in a file git would publish", () => {
  const files = execFileSync(
    "git",
    ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
    {
      cwd: ROOT,
      encoding: "utf8",
    },
  )
    .split("\0")
    .filter((file) => file !== "" && existsSync(join(ROOT, file)))
    .filter((file) => !GENERATED_FROM_CHANGESETS.test(file));

  const found = files.flatMap((file) =>
    privateNamesIn(readFileSync(join(ROOT, file), "utf8")).map((name) => `${file}: ${name}`),
  );

  expect(files).toContain("AGENTS.md");
  expect(found, "this repo is public; add a repo to PUBLIC_REPOS only once it is public").toEqual(
    [],
  );
});
