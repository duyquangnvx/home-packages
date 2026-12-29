import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { z } from "zod";

import { type Files, start, tempRepo } from "./temp-repo.ts";

const CONFIG = pathToFileURL(
  join(import.meta.dirname, "..", "..", "src", "modules", "oxlint-config", "index.ts"),
).href;

const reportSchema = z.object({
  diagnostics: z.array(
    z.object({ code: z.string().optional(), message: z.string(), filename: z.string() }),
  ),
});

export function lintRepo(files: Files, options = "{}"): string {
  return tempRepo({
    ".gitignore": "node_modules\noxlint.config.ts\n",
    "package.json": '{ "type": "module" }',
    "tsconfig.json": JSON.stringify({
      compilerOptions: {
        module: "nodenext",
        strict: true,
        noEmit: true,
        types: ["node"],
        allowImportingTsExtensions: true,
      },
    }),
    "oxlint.config.ts": `import { oxlintConfig } from ${JSON.stringify(CONFIG)};\nexport default oxlintConfig(${options});\n`,
    ...files,
  });
}

export async function lint(repo: string, ...args: readonly string[]): Promise<readonly string[]> {
  const oxlint = join(repo, "node_modules", "oxlint", "bin", "oxlint");
  const { finished } = start(process.execPath, [oxlint, "--format=json", ...args], repo);
  const { stdout, stderr } = await finished;
  if (!stdout.startsWith("{")) throw new Error(`Expected a JSON report, got ${stdout}${stderr}`);
  return reportSchema
    .parse(JSON.parse(stdout))
    .diagnostics.map(
      ({ filename, code, message }) => `${filename.replaceAll("\\", "/")} ${code ?? message}`,
    )
    .toSorted();
}
