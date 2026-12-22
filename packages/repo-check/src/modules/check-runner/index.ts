import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

import { runSteps } from "./lib/run-steps.ts";
import { findSteps } from "./lib/steps.ts";

const MACHINE_LOCK = join(homedir(), ".agents", "home", "scripts", "machine-lock.ts");
const NODE_ON_PATH = "node";
const LOCKED = "--locked";
const FAILED_EXIT = 1;
const USAGE_EXIT = 2;

function rerunBehindMachineLock(names: readonly string[], program: string): boolean {
  const command = [NODE_ON_PATH, program, LOCKED, ...names];
  return spawnSync(process.execPath, [MACHINE_LOCK, ...command], { stdio: "inherit" }).status === 0;
}

export function runCheck(args: readonly string[], program: string): number {
  const locked = args[0] === LOCKED;
  const names = locked ? args.slice(1) : args;
  const found = findSteps(names, process.cwd());
  if (!found.ok) {
    process.stderr.write(`repo-check: ${found.reason}\n`);
    return USAGE_EXIT;
  }
  const passed =
    !locked && existsSync(MACHINE_LOCK)
      ? rerunBehindMachineLock(names, program)
      : runSteps(found.steps);
  return passed ? 0 : FAILED_EXIT;
}
