import { z } from "zod";

import { parseReport } from "./json-report.ts";
import { pnpm } from "./pnpm.ts";
import type { StepReport } from "./step-report.ts";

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

function failures(script: string): readonly string[] {
  const command = `${script.replace(FORMAT_OPTION, "")} --format=json`;
  const { stdout } = pnpm(["exec", "--shell-mode", command], "pipe");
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

export const oxlintReport = (script: string): StepReport => ({
  args: [],
  failures: () => failures(script),
});
