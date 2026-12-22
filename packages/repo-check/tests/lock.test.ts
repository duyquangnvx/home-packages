import { once } from "node:events";
import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { createServer, type Server, type Socket } from "node:net";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";

import { describe, expect, it, onTestFinished } from "vitest";

import {
  BINS,
  packageJson,
  runBin,
  start,
  startBin,
  tempDir,
  tempRepo,
} from "./support/temp-repo.ts";

const LOCK = join(".agents", "home", "scripts", "machine-lock.ts");
const INSTALLED = join(homedir(), LOCK);
const STAND_IN = join(import.meta.dirname, "support", "stand-in-lock.ts");

const locks = [
  { name: "a stand-in for the lock", file: STAND_IN },
  ...(existsSync(INSTALLED) ? [{ name: "the installed lock", file: INSTALLED }] : []),
];

type Holder = { readonly port: string; readonly release: () => void };

async function holdPort(): Promise<Holder> {
  const waiting = new Set<Socket>();
  const server: Server = createServer((socket) => {
    waiting.add(socket);
    socket.on("error", () => socket.destroy());
    socket.write("machine-lock another check\n");
  });
  server.listen({ host: "127.0.0.1", port: 0 });
  await once(server, "listening");
  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error(`Expected the holder to listen on a port, got ${address}`);
  }
  const release = (): void => {
    server.close();
    for (const socket of waiting) socket.destroy();
  };
  onTestFinished(release);
  return { port: String(address.port), release };
}

function homeWithLock(file: string): string {
  const home = tempDir();
  mkdirSync(join(home, ".agents", "home", "scripts"), { recursive: true });
  copyFileSync(file, join(home, LOCK));
  return home;
}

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
  const holder = await holdPort();
  holder.release();

  const { code, stdout } = await start(node, [BINS["repo-check"], "one"], repoLogging(), {
    env: { HOME: home, USERPROFILE: home, MACHINE_LOCK_PORT: holder.port },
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
