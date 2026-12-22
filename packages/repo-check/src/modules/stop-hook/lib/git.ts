import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";

const OUTPUT_LIMIT = 64 * 1024 * 1024;

const git = (...args: readonly string[]): string =>
  execFileSync("git", args, { encoding: "utf8", maxBuffer: OUTPUT_LIMIT });

const hasHead = (): boolean =>
  spawnSync("git", ["rev-parse", "--verify", "--quiet", "HEAD"]).status === 0;

export const gitPath = (name: string): string => git("rev-parse", "--git-path", name).trim();

export function changesSinceHead(): string | undefined {
  const diff = hasHead()
    ? git("diff", "HEAD", "--binary")
    : git("diff", "--cached", "--binary") + git("diff", "--binary");
  const untracked = git("ls-files", "--others", "--exclude-standard", "-z")
    .split("\0")
    .filter(Boolean);
  if (diff === "" && untracked.length === 0) return undefined;
  const contents = untracked.length === 0 ? "" : git("hash-object", "--", ...untracked);
  return createHash("sha256")
    .update([diff, ...untracked, contents].join("\0"))
    .digest("hex");
}
