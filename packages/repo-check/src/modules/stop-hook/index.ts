import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { z } from "zod";

import { parseJson } from "../json-input/index.ts";
import { changesSinceHead, gitPath, OUTPUT_LIMIT_BYTES } from "./lib/git.ts";

const CHECK = "pnpm check:fast";
const MAX_ATTEMPTS = 3;
const TAIL_LINES = 60;
const REASON_LENGTH = 200;
const LET_STOP_EXIT = 0;
const KEEP_WORKING_EXIT = 2;

const stopInputSchema = z.object({ session_id: z.string().regex(/^[\w-]+$/u) });

const readState = (file: string): string =>
  existsSync(file) ? readFileSync(file, "utf8").trim() : "";

export function checkBeforeStop(hookInput: string): number {
  const { session_id: session } = parseJson(stopInputSchema, hookInput, "the Stop hook's input");
  const stateDir = gitPath("repo-check-stop");
  const passedFile = join(stateDir, "passed");
  const attemptsFile = join(stateDir, `attempts-${session}`);

  const changes = changesSinceHead();
  if (changes.kind === "none") return LET_STOP_EXIT;
  if (changes.kind === "known" && changes.fingerprint === readState(passedFile)) {
    return LET_STOP_EXIT;
  }
  const attempt = Number(readState(attemptsFile) || "0") + 1;
  if (attempt > MAX_ATTEMPTS) return LET_STOP_EXIT;

  if (changes.kind === "unreadable") {
    process.stderr.write(
      `repo-check-stop: checking changes it cannot tell apart from the last ones: ${changes.reason.slice(0, REASON_LENGTH)}\n`,
    );
  }
  const check = spawnSync(CHECK, { shell: true, encoding: "utf8", maxBuffer: OUTPUT_LIMIT_BYTES });
  mkdirSync(stateDir, { recursive: true });
  if (check.status === 0) {
    if (changes.kind === "known") writeFileSync(passedFile, changes.fingerprint);
    rmSync(attemptsFile, { force: true });
    return LET_STOP_EXIT;
  }
  writeFileSync(attemptsFile, String(attempt));
  const tail = `${check.stdout}${check.stderr}`.trimEnd().split("\n").slice(-TAIL_LINES);
  process.stderr.write(
    `${tail.join("\n")}\n\n${CHECK} failed on the uncommitted changes (attempt ${attempt} of ${MAX_ATTEMPTS}). Fix the cause of each failure above, then finish.\n`,
  );
  return KEEP_WORKING_EXIT;
}
