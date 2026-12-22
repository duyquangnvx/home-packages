import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { oxlintReport } from "./oxlint-report.ts";
import { pnpm } from "./pnpm.ts";
import { NO_REPORT, type StepReport } from "./step-report.ts";
import type { Step } from "./steps.ts";
import { vitestReport } from "./vitest-report.ts";

const LISTED_PER_STEP = 20;
const SEVERAL_COMMANDS = /[;&|\n]/u;

type FailedStep = { readonly name: string; readonly failures: readonly string[] };

function reportOf({ script }: Step, reportFile: string): StepReport {
  if (SEVERAL_COMMANDS.test(script)) return NO_REPORT;
  const [program] = script.trim().split(/\s/u);
  if (program === "oxlint") return oxlintReport(script);
  if (program === "vitest") return vitestReport(script, reportFile, process.cwd());
  return NO_REPORT;
}

function readFailures(report: StepReport): readonly string[] {
  try {
    return report.failures();
  } catch (error) {
    if (!(error instanceof Error)) throw error;
    return [`${error.message.split("\n")[0]}; the step's output above shows what failed`];
  }
}

function runStep(step: Step, reportFile: string): readonly FailedStep[] {
  process.stdout.write(`\n> ${step.name}\n`);
  const report = reportOf(step, reportFile);
  const { status } = pnpm(["run", "--silent", step.name, ...report.args]);
  return status === 0 ? [] : [{ name: step.name, failures: readFailures(report) }];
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

export function runSteps(steps: readonly Step[]): boolean {
  const reports = mkdtempSync(join(tmpdir(), "repo-check-"));
  try {
    const failed = steps.flatMap((step, index) => runStep(step, join(reports, `${index}.json`)));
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
