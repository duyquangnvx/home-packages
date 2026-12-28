import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

const TYPESCRIPT = ["*.ts", "*.tsx", "*.mts", "*.cts"];

export function typescriptFiles(dir: string, except: readonly string[]): readonly string[] {
  const excluded = except.map((glob) => `:(exclude,glob)${glob}`);
  const listed = execFileSync(
    "git",
    [
      "ls-files",
      "-z",
      "--cached",
      "--others",
      "--exclude-standard",
      "--deduplicate",
      "--",
      ...TYPESCRIPT,
      ...excluded,
    ],
    { cwd: dir, encoding: "utf8", maxBuffer: Number.MAX_SAFE_INTEGER },
  );
  return listed.split("\0").filter((file) => file !== "" && existsSync(join(dir, file)));
}
