import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";

import { describe, expect, it } from "vitest";

import { freePort, holdPort, homeWithLock, locks, STAND_IN } from "./support/locks.ts";
import {
  BINS,
  packageJson,
  runBin,
  start,
  startBin,
  tempDir,
  tempRepo,
} from "./support/temp-repo.ts";

const repoLogging = (): string =>
  tempRepo({
    "package.json": packageJson({
      one: "node -e \"fs.appendFileSync('ran', process.env.MACHINE_LOCK_HELD ?? 'unlocked')\"",
      two: "exit 1",
    }),
  });

describe.each(locks)("with $name", ({ file }) => {
  it("waits for the lock, then runs the steps once while holding it", async () => {
    const holder = await holdPort();
    const home = homeWithLock(file);
    const repo = repoLogging();
    const { stderrSoFar, finished } = startBin("repo-check", ["one", "two"], repo, {
      env: { HOME: home, USERPROFILE: home, MACHINE_LOCK_PORT: holder.port },
    });

    await expect.poll(stderrSoFar, { timeout: 10_000 }).toContain("waiting for");
    expect(existsSync(join(repo, "ran"))).toBe(false);
    holder.release();
    const { code, stdout } = await finished;

    expect(readFileSync(join(repo, "ran"), "utf8")).toBe("1");
    expect(stdout.trimEnd()).toMatch(/RESULT: FAIL \(two\)$/u);
    expect(code).toBe(1);
  });
});

it("gets through a lock that starts it in a shell, from a Node whose path has a space", async () => {
  const home = homeWithLock(STAND_IN);
  const node = join(tempDir(), "Program Files", basename(process.execPath));
  mkdirSync(dirname(node));
  copyFileSync(process.execPath, node);

  const { code, stdout } = await start(node, [BINS["repo-check"], "one"], repoLogging(), {
    env: { HOME: home, USERPROFILE: home, MACHINE_LOCK_PORT: await freePort() },
  }).finished;

  expect(stdout.trimEnd()).toMatch(/RESULT: PASS$/u);
  expect(code).toBe(0);
});

it("runs without the lock where none is installed", async () => {
  const repo = repoLogging();

  const { code, stderr } = await runBin("repo-check", ["one"], repo);

  expect(readFileSync(join(repo, "ran"), "utf8")).toBe("unlocked");
  expect(stderr).toBe("");
  expect(code).toBe(0);
});
