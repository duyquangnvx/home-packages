import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { Children } from "./children.ts";
import { oxlintReport } from "./oxlint-report.ts";
import { NO_REPORT, type StepReport } from "./step-report.ts";
import type { Step } from "./steps.ts";
import { vitestReport } from "./vitest-report.ts";

const LISTED_PER_STEP = 20;
const PNPM_NEEDS_A_SHELL = process.platform === "win32";
const SEVERAL_COMMANDS = /[;&|\n]/u;

type FailedStep = { readonly name: string; readonly failures: readonly string[] };

function reportOf({ script }: Step, reportFile: string): StepReport {
  if (SEVERAL_COMMANDS.test(script)) return NO_REPORT;
  const [program] = script.trim().split(/\s/u);
  if (program === "oxlint") return oxlintReport(script, process.cwd());
  if (program === "vitest") return vitestReport(script, reportFile, process.cwd());
  return NO_REPORT;
}

async function readFailures(report: StepReport, children: Children): Promise<readonly string[]> {
  try {
    return await report.failures(children);
  } catch (error) {
    if (!(error instanceof Error)) throw error;
    return [`${error.message.split("\n")[0]}; the step's output above shows what failed`];
  }
}

async function runScript(
  name: string,
  args: readonly string[],
  { run }: Children,
): Promise<boolean> {
  const pnpmArgs = ["run", "--silent", name, ...args];
  const { ok } = await run(
    PNPM_NEEDS_A_SHELL
      ? {
          command: ["pnpm", ...pnpmArgs.map((arg) => `"${arg}"`)].join(" "),
          shell: true,
          stdout: "inherit",
        }
      : { command: "pnpm", args: pnpmArgs, stdout: "inherit" },
  );
  return ok;
}

async function runStep(
  step: Step,
  reportFile: string,
  children: Children,
): Promise<readonly FailedStep[]> {
  process.stdout.write(`\n> ${step.name}\n`);
  const report = reportOf(step, reportFile);
  if (await runScript(step.name, report.args, children)) return [];
  if (children.stoppedBy() !== undefined) return [];
  return [{ name: step.name, failures: await readFailures(report, children) }];
}

function failuresBlock(failed: readonly FailedStep[]): readonly string[] {
  const sections = failed.flatMap(({ name, failures }) => {
    if (failures.length === 0) return [];
    const more = failures.length - LISTED_PER_STEP;
    return [
      `  ${name}`,
      ...failures.slice(0, LISTED_PER_STEP).map((failure) => `    ${failure}`),
      ...(more > 0 ? [`    …and ${more} more`] : []),
    ];
  });
  return sections.length === 0 ? [] : ["Failures:", ...sections, ""];
}

export async function runSteps(steps: readonly Step[], children: Children): Promise<boolean> {
  const reports = mkdtempSync(join(tmpdir(), "repo-check-"));
  try {
    const failed: FailedStep[] = [];
    for (const [index, step] of steps.entries()) {
      failed.push(...(await runStep(step, join(reports, `${index}.json`), children)));
      if (children.stoppedBy() !== undefined) return false;
    }
    const verdict =
      failed.length === 0
        ? "RESULT: PASS"
        : `RESULT: FAIL (${failed.map(({ name }) => name).join(", ")})`;
    process.stdout.write(["", ...failuresBlock(failed), verdict, ""].join("\n"));
    return failed.length === 0;
  } finally {
    rmSync(reports, { recursive: true, force: true });
  }
}
