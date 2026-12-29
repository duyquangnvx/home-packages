import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { expect, it } from "vitest";

import { type Finished, packageJson, runBin, tempRepo, writeFiles } from "./support/temp-repo.ts";

const CHECK_FAST =
  "node -e \"fs.appendFileSync('.git/runs', 'x'); console.log('lint says ' + fs.readFileSync('state', 'utf8')); process.exit(fs.readFileSync('state', 'utf8') === 'good' ? 0 : 1)\"";

function git(repo: string, ...args: readonly string[]): void {
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args], {
    cwd: repo,
    stdio: "ignore",
  });
}

function uncommittedRepo(): string {
  const repo = tempRepo({
    "package.json": packageJson({ "check:fast": CHECK_FAST }),
    state: "good",
    "state.log": "",
  });
  git(repo, "init");
  return repo;
}

function committedRepo(): string {
  const repo = uncommittedRepo();
  git(repo, "add", "-A");
  git(repo, "commit", "--message", "start");
  return repo;
}

const stop = (repo: string, session = "session-1"): Promise<Finished> =>
  runBin("repo-check-stop", [], repo, { input: JSON.stringify({ session_id: session }) });

const runs = (repo: string): number => {
  const file = join(repo, ".git", "runs");
  return existsSync(file) ? readFileSync(file, "utf8").length : 0;
};

it("lets the agent stop without a check when nothing changed", async () => {
  const repo = committedRepo();

  expect((await stop(repo)).code).toBe(0);
  expect(runs(repo)).toBe(0);
});

it("sends the agent back three times with the check's output, then gives up", async () => {
  const repo = committedRepo();
  writeFileSync(join(repo, "state"), "bad");

  for (const attempt of [1, 2, 3]) {
    const { code, stderr } = await stop(repo);
    expect(code).toBe(2);
    expect(stderr).toContain("lint says bad");
    expect(stderr).toContain(`attempt ${attempt} of 3`);
  }

  expect(await stop(repo)).toEqual({ code: 0, stdout: "", stderr: "" });
  expect(runs(repo)).toBe(3);
  expect((await stop(repo, "session-2")).code).toBe(2);
});

it("counts attempts from zero again after a pass", async () => {
  const repo = committedRepo();
  writeFileSync(join(repo, "state"), "bad");
  await stop(repo);
  writeFiles(repo, { state: "good", "new.txt": "1" });
  await stop(repo);
  writeFileSync(join(repo, "state"), "bad");

  expect((await stop(repo)).stderr).toContain("attempt 1 of 3");
});

it("checks passed changes again only once they change, untracked files included", async () => {
  const repo = committedRepo();
  writeFileSync(join(repo, "new.txt"), "1");

  expect((await stop(repo)).code).toBe(0);
  expect((await stop(repo)).code).toBe(0);
  expect(runs(repo)).toBe(1);

  writeFileSync(join(repo, "new.txt"), "2");
  await stop(repo);
  expect(runs(repo)).toBe(2);
});

it("checks a repo that has no commit yet", async () => {
  const repo = uncommittedRepo();
  writeFileSync(join(repo, "state"), "bad");

  expect((await stop(repo)).code).toBe(2);
});

it.each([
  { input: "{ not json", says: "expected the Stop hook's input to be JSON" },
  { input: "{}", says: "expected the Stop hook's input to match its schema: session_id: " },
])("says what is wrong with the input $input", async ({ input, says }) => {
  const { code, stderr } = await runBin("repo-check-stop", [], committedRepo(), { input });

  expect(stderr).toContain(says);
  expect(code).toBe(1);
});

const LONG_NAME = "n".repeat(170);
const OVER_THE_OUTPUT_LIMIT = 65 * 1024 * 1024;

it.each([
  {
    changes: "an untracked repo inside it",
    make: (repo: string) => {
      mkdirSync(join(repo, "nested"));
      git(join(repo, "nested"), "init");
      writeFileSync(join(repo, "nested", "file"), "1");
      git(join(repo, "nested"), "add", "-A");
      git(join(repo, "nested"), "commit", "--message", "start");
    },
  },
  {
    changes: "an untracked symlink to nothing",
    make: (repo: string) => symlinkSync(join(repo, "nowhere"), join(repo, "link")),
  },
  {
    changes: "more untracked names than a command line holds",
    make: (repo: string) => {
      for (let i = 0; i < 12_000; i += 1) writeFileSync(join(repo, `${LONG_NAME}${i}`), "");
    },
  },
  {
    changes: "a diff too large to read",
    make: (repo: string) =>
      writeFileSync(join(repo, "state.log"), "changed\n".repeat(OVER_THE_OUTPUT_LIMIT / 8)),
  },
])("still checks, and still gives up, with $changes", async ({ make }) => {
  const repo = committedRepo();
  make(repo);

  expect((await stop(repo)).code).toBe(0);
  expect(runs(repo)).toBe(1);

  writeFileSync(join(repo, "state"), "bad");
  for (const attempt of [1, 2, 3]) {
    const { code, stderr } = await stop(repo);
    expect(code).toBe(2);
    expect(stderr).toContain(`attempt ${attempt} of 3`);
  }
  expect((await stop(repo)).code).toBe(0);
  expect(runs(repo)).toBe(4);
});
