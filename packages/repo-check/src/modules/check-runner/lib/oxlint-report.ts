import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

import { z } from "zod";

import { parseReport } from "./json-report.ts";
import type { StepReport } from "./step-report.ts";

const PROGRAM = /^\s*oxlint/u;
const OUTPUT_LIMIT = 64 * 1024 * 1024;
const FORMAT_OPTION = /\s(?:--format|-f)(?:=|\s+)\S+/gu;

const reportSchema = z.object({
  diagnostics: z.array(
    z.object({
      code: z.string().optional(),
      message: z.string(),
      severity: z.string(),
      filename: z.string(),
      labels: z.array(z.object({ span: z.object({ line: z.number() }) })),
    }),
  ),
});

function oxlintIn(dir: string): string {
  const requireFromRepo = createRequire(join(dir, "package.json"));
  return join(dirname(requireFromRepo.resolve("oxlint/package.json")), "bin", "oxlint");
}

function failures(script: string, dir: string): readonly string[] {
  const oxlint = `node "${oxlintIn(dir)}"`;
  const command = script.replace(PROGRAM, () => oxlint).replace(FORMAT_OPTION, "");
  const { stdout } = spawnSync(`${command} --format=json`, {
    cwd: dir,
    shell: true,
    encoding: "utf8",
    maxBuffer: OUTPUT_LIMIT,
  });
  const { diagnostics } = parseReport(reportSchema, stdout, "Oxlint");
  const errors = diagnostics.filter(({ severity }) => severity === "error");
  return (errors.length === 0 ? diagnostics : errors)
    .map(({ filename, labels: [label], code, message }) => ({
      file: filename.replaceAll("\\", "/"),
      line: label?.span.line ?? 1,
      what: code ?? message,
    }))
    .toSorted((a, b) => a.file.localeCompare(b.file) || a.line - b.line)
    .map(({ file, line, what }) => `${file}:${line} ${what}`);
}

export const oxlintReport = (script: string, dir: string): StepReport => ({
  args: [],
  failures: () => failures(script, dir),
});
