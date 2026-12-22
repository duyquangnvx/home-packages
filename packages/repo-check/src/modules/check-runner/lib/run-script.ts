import { spawnSync } from "node:child_process";

const PNPM_NEEDS_A_SHELL = process.platform === "win32";

export function runScript(name: string, args: readonly string[]): boolean {
  const pnpmArgs = ["run", "--silent", name, ...args];
  const run = PNPM_NEEDS_A_SHELL
    ? spawnSync(["pnpm", ...pnpmArgs.map((arg) => `"${arg}"`)].join(" "), {
        stdio: "inherit",
        shell: true,
      })
    : spawnSync("pnpm", pnpmArgs, { stdio: "inherit" });
  if (run.error !== undefined) {
    process.stderr.write(`repo-check: could not run pnpm: ${run.error.message}\n`);
  }
  return run.status === 0;
}
