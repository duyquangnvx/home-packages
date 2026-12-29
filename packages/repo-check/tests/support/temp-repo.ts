import { type ChildProcess, execFileSync, spawn } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";

import { onTestFinished } from "vitest";

const PACKAGE = join(import.meta.dirname, "..", "..");
const INHERITED = [
  "PATH",
  "PNPM_HOME",
  "TMPDIR",
  "TEMP",
  "TMP",
  "SystemRoot",
  "ComSpec",
  "PATHEXT",
  "APPDATA",
  "LOCALAPPDATA",
];
const INSTALLED_BINS = join(PACKAGE, "node_modules", ".bin");
const ON_WINDOWS = process.platform === "win32";

export const BINS = {
  "repo-check": join(PACKAGE, "src", "bin", "repo-check.ts"),
  "repo-check-modules": join(PACKAGE, "src", "bin", "repo-check-modules.ts"),
  "repo-check-stop": join(PACKAGE, "src", "bin", "repo-check-stop.ts"),
  "repo-check-types": join(PACKAGE, "src", "bin", "repo-check-types.ts"),
} as const;

export type Files = Readonly<Record<string, string>>;

export type Finished = {
  readonly code: number | null;
  readonly stdout: string;
  readonly stderr: string;
};

type RunOptions = {
  readonly env?: Files;
  readonly input?: string;
};

export type Running = {
  readonly child: ChildProcess;
  readonly stderrSoFar: () => string;
  readonly finished: Promise<Finished>;
};

export function tempDir(): string {
  const dir = realpathSync.native(mkdtempSync(join(tmpdir(), "repo-check-test-")));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));
  return dir;
}

export function writeFiles(dir: string, files: Files): void {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), content);
  }
}

function linkInstalledPackages(nodeModules: string): void {
  const installed = join(PACKAGE, "node_modules");
  const names = readdirSync(installed).flatMap((name) => {
    if (name.startsWith(".")) return [];
    if (!name.startsWith("@")) return [name];
    return readdirSync(join(installed, name)).map((scoped) => join(name, scoped));
  });
  for (const name of names) {
    mkdirSync(dirname(join(nodeModules, name)), { recursive: true });
    symlinkSync(realpathSync.native(join(installed, name)), join(nodeModules, name), "junction");
  }
}

export function tempRepo(files: Files): string {
  const dir = tempDir();
  writeFiles(dir, { ".gitignore": "node_modules\n", ...files });
  linkInstalledPackages(join(dir, "node_modules"));
  return dir;
}

export function gitRepo(files: Files): string {
  const repo = tempRepo(files);
  execFileSync("git", ["init", "-q"], { cwd: repo });
  return repo;
}

export const packageJson = (scripts: Files): string =>
  JSON.stringify({ name: "temp-repo", private: true, type: "module", scripts });

export function start(
  command: string,
  args: readonly string[],
  cwd: string,
  { env = {}, input = "" }: RunOptions = {},
): Running {
  const inherited = Object.fromEntries(
    INHERITED.flatMap((name) => {
      const value = process.env[name];
      if (value === undefined) return [];
      return [[name, name === "PATH" ? `${INSTALLED_BINS}${delimiter}${value}` : value]];
    }),
  );
  const options = { cwd, env: { HOME: cwd, USERPROFILE: cwd, ...inherited, ...env } };
  const child =
    ON_WINDOWS && command === "pnpm"
      ? spawn([command, ...args.map((arg) => `"${arg}"`)].join(" "), { ...options, shell: true })
      : spawn(command, args, options);
  let stdout = "";
  let stderr = "";
  child.stdout.setEncoding("utf8").on("data", (chunk: string) => {
    stdout += chunk;
  });
  child.stderr.setEncoding("utf8").on("data", (chunk: string) => {
    stderr += chunk;
  });
  child.stdin.end(input);
  const finished = new Promise<Finished>((resolve, reject) => {
    child.once("error", reject);
    child.once("close", (code) => resolve({ code, stdout, stderr }));
  });
  return { child, stderrSoFar: () => stderr, finished };
}

export const startBin = (
  bin: keyof typeof BINS,
  args: readonly string[],
  cwd: string,
  options?: RunOptions,
): Running => start(process.execPath, [BINS[bin], ...args], cwd, options);

export const runBin = (...args: Parameters<typeof startBin>): Promise<Finished> =>
  startBin(...args).finished;
