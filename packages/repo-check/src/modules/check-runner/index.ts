import { existsSync } from "node:fs";
import { constants, homedir } from "node:os";
import { join } from "node:path";

import { type Children, withChildren } from "./lib/children.ts";
import { runSteps } from "./lib/run-steps.ts";
import { findSteps } from "./lib/steps.ts";

const MACHINE_LOCK = join(homedir(), ".agents", "home", "scripts", "machine-lock.ts");
const NODE_ON_PATH = "node";
const LOCKED = "--locked";
const LIGHT_LANE = "--light";
const STEPS_WITHOUT_TESTS = new Set(["build", "format:check", "knip", "lint", "typecheck"]);
const FAILED_EXIT = 1;
const USAGE_EXIT = 2;
const SIGNAL_EXIT_BASE = 128;

async function rerunBehindMachineLock(
  names: readonly string[],
  program: string,
  children: Children,
): Promise<boolean> {
  const lane = names.every((name) => STEPS_WITHOUT_TESTS.has(name)) ? [LIGHT_LANE] : [];
  const { ok } = await children.run({
    command: process.execPath,
    args: [MACHINE_LOCK, ...lane, NODE_ON_PATH, program, LOCKED, ...names],
    stdout: "inherit",
  });
  return ok;
}

export async function runCheck(args: readonly string[], program: string): Promise<number> {
  const locked = args[0] === LOCKED;
  const names = locked ? args.slice(1) : args;
  const found = findSteps(names, process.cwd());
  if (!found.ok) {
    process.stderr.write(`repo-check: ${found.reason}\n`);
    return USAGE_EXIT;
  }
  return withChildren(async (children) => {
    const passed =
      !locked && existsSync(MACHINE_LOCK)
        ? await rerunBehindMachineLock(names, program, children)
        : await runSteps(found.steps, children);
    const signal = children.stoppedBy();
    if (signal !== undefined) return SIGNAL_EXIT_BASE + constants.signals[signal];
    return passed ? 0 : FAILED_EXIT;
  });
}
