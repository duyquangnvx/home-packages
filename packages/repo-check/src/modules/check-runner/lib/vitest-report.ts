import { readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { join, relative } from "node:path";

import { z } from "zod";

import { parseJson } from "../../json-input/index.ts";
import { NO_REPORT, type StepReport } from "./step-report.ts";

const configSchema = z.object({
  configDefaults: z.object({ reporters: z.array(z.string()) }),
});

const reportSchema = z.object({
  testResults: z.array(
    z.object({
      name: z.string(),
      status: z.string(),
      message: z.string(),
      assertionResults: z.array(
        z.object({
          ancestorTitles: z.array(z.string()),
          title: z.string(),
          status: z.string(),
        }),
      ),
    }),
  ),
});

function defaultReporters(dir: string): readonly string[] {
  const requireFromRepo = createRequire(join(dir, "package.json"));
  return configSchema.parse(requireFromRepo("vitest/config")).configDefaults.reporters;
}

function failures(reportFile: string, dir: string): readonly string[] {
  const root = realpathSync.native(dir);
  const { testResults } = parseJson(
    reportSchema,
    readFileSync(reportFile, "utf8"),
    "the report from Vitest",
  );
  return testResults.flatMap(({ name, status, message, assertionResults }) => {
    const file = relative(root, name).replaceAll("\\", "/");
    const failed = assertionResults.filter((assertion) => assertion.status === "failed");
    if (failed.length === 0) {
      return status === "failed" ? [`${file}: ${message.split("\n")[0] ?? ""}`] : [];
    }
    return failed.map(({ ancestorTitles, title }) => [file, ...ancestorTitles, title].join(" > "));
  });
}

export function vitestReport(script: string, reportFile: string, dir: string): StepReport {
  if (script.includes("--outputFile")) return NO_REPORT;
  const jsonArgs = ["--reporter=json", `--outputFile.json=${reportFile}`];
  const report = { args: jsonArgs, failures: async () => failures(reportFile, dir) };
  if (script.includes("--reporter")) return report;
  try {
    const reporters = defaultReporters(dir).map((reporter) => `--reporter=${reporter}`);
    return { ...report, args: [...reporters, ...jsonArgs] };
  } catch (error) {
    return {
      args: [],
      failures: async () => {
        throw error;
      },
    };
  }
}
