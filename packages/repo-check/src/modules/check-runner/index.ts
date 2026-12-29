import { constants } from "node:os";

import { withChildren } from "./lib/children.ts";
import { runSteps } from "./lib/run-steps.ts";
import { findSteps } from "./lib/steps.ts";

const FAILED_EXIT = 1;
const USAGE_EXIT = 2;
const SIGNAL_EXIT_BASE = 128;

export async function runCheck(names: readonly string[]): Promise<number> {
  const found = findSteps(names, process.cwd());
  if (!found.ok) {
    process.stderr.write(`repo-check: ${found.reason}\n`);
    return USAGE_EXIT;
  }
  return withChildren(async (children) => {
    const passed = await runSteps(found.steps, children);
    const signal = children.stoppedBy();
    if (signal !== undefined) return SIGNAL_EXIT_BASE + constants.signals[signal];
    return passed ? 0 : FAILED_EXIT;
  });
}
