import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, isAbsolute, join } from "node:path";

const DIAGNOSTIC = /\berror TS\d+:/u;

type Checked = {
  readonly passed: boolean;
  readonly filesRead: readonly string[];
  readonly messages: readonly string[];
};

const isFileRead = (line: string): boolean => isAbsolute(line) && !DIAGNOSTIC.test(line);

function tscIn(dir: string): string {
  const requireFromRepo = createRequire(join(dir, "package.json"));
  return join(dirname(requireFromRepo.resolve("typescript/package.json")), "bin", "tsc");
}

export function check(tsconfig: string, dir: string): Checked {
  const { status, stdout, stderr, error } = spawnSync(
    process.execPath,
    [tscIn(dir), "--noEmit", "--pretty", "false", "--listFiles", "-p", tsconfig],
    { cwd: dir, encoding: "utf8", maxBuffer: Number.MAX_SAFE_INTEGER },
  );
  if (error !== undefined) throw error;
  const lines = `${stdout}${stderr}`.split(/\r?\n/u).filter((line) => line !== "");
  return {
    passed: status === 0,
    filesRead: lines.filter(isFileRead),
    messages: lines.filter((line) => !isFileRead(line)),
  };
}
