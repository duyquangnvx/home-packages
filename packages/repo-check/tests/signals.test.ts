import {
  chmodSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  packageJson,
  type Running,
  startBin,
  tempDir,
  tempRepo,
  writeFiles,
} from "./support/temp-repo.ts";

const SIGTERM_EXIT = 143;

const SLOW_TO_STOP = `
import { writeFileSync } from "node:fs";
process.on("SIGTERM", () => {
  setTimeout(() => {
    writeFileSync("stopped", "");
    process.exit(0);
  }, 300);
});
writeFileSync("started", "");
setInterval(() => {}, 1000);
`;

function startIn(repo: string, steps: readonly string[]): Running {
  mkdirSync(join(repo, "tmp"));
  return startBin("repo-check", steps, repo, { env: { TMPDIR: join(repo, "tmp") } });
}

async function terminateOnceStarted(repo: string, { child, finished }: Running): Promise<void> {
  await expect.poll(() => existsSync(join(repo, "started")), { timeout: 10_000 }).toBe(true);
  child.kill("SIGTERM");
  const { code, stdout } = await finished;

  expect(code).toBe(SIGTERM_EXIT);
  expect(stdout).not.toContain("RESULT:");
  expect(readdirSync(join(repo, "tmp"))).toEqual([]);
}

const steppingRepo = (): string =>
  tempRepo({
    "package.json": packageJson({
      slow: "node slow.mjs",
      next: "node -e \"fs.writeFileSync('next', '')\"",
    }),
    "slow.mjs": SLOW_TO_STOP,
  });

describe.skipIf(process.platform === "win32")("SIGTERM", () => {
  it("stops the running step, waits for it, and starts no other", async () => {
    const repo = steppingRepo();

    await terminateOnceStarted(repo, startIn(repo, ["slow", "next"]));

    expect(existsSync(join(repo, "stopped"))).toBe(true);
    expect(existsSync(join(repo, "next"))).toBe(false);
  });

  it("stops the second run of a failed Oxlint step", async () => {
    const repo = tempDir();
    writeFiles(repo, {
      "package.json": packageJson({ lint: "oxlint" }),
      "node_modules/.bin/oxlint": "#!/bin/sh\nexit 1\n",
      "node_modules/oxlint/package.json": '{ "name": "oxlint", "type": "module" }',
      "node_modules/oxlint/bin/oxlint": "",
    });
    writeFileSync(join(repo, "node_modules/oxlint/bin/oxlint"), SLOW_TO_STOP);
    chmodSync(join(repo, "node_modules/.bin/oxlint"), 0o755);

    await terminateOnceStarted(repo, startIn(repo, ["lint"]));

    expect(readFileSync(join(repo, "stopped"), "utf8")).toBe("");
  });
});
