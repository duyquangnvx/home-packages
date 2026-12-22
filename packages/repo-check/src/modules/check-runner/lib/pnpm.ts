import { spawnSync, type SpawnSyncReturns } from "node:child_process";

const PNPM_NEEDS_A_SHELL = process.platform === "win32";
const OUTPUT_LIMIT = 64 * 1024 * 1024;

const forCmdShell = (arg: string): string =>
  /^[\w@+=:,./\\-]+$/u.test(arg) ? arg : `"${arg.replaceAll('"', '""')}"`;

export function pnpm(
  args: readonly string[],
  stdout: "inherit" | "pipe" = "inherit",
): SpawnSyncReturns<string> {
  const run = spawnSync("pnpm", PNPM_NEEDS_A_SHELL ? args.map(forCmdShell) : args, {
    stdio: ["inherit", stdout, stdout === "pipe" ? "ignore" : "inherit"],
    shell: PNPM_NEEDS_A_SHELL,
    encoding: "utf8",
    maxBuffer: OUTPUT_LIMIT,
  });
  if (run.error !== undefined) {
    process.stderr.write(`repo-check: could not run pnpm: ${run.error.message}\n`);
  }
  return run;
}
