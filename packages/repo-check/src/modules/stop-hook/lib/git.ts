import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";

export const OUTPUT_LIMIT_BYTES = 67_108_864;

const git = (...args: readonly string[]): string =>
  execFileSync("git", args, {
    encoding: "utf8",
    maxBuffer: OUTPUT_LIMIT_BYTES,
    stdio: ["ignore", "pipe", "pipe"],
  });

const hasHead = (): boolean =>
  spawnSync("git", ["rev-parse", "--verify", "--quiet", "HEAD"]).status === 0;

export const gitPath = (name: string): string => git("rev-parse", "--git-path", name).trim();

export type Changes =
  | { readonly kind: "none" }
  | { readonly kind: "known"; readonly fingerprint: string }
  | { readonly kind: "unreadable"; readonly reason: string };

function readChanges(): Changes {
  const diff = hasHead()
    ? git("diff", "HEAD", "--binary")
    : git("diff", "--cached", "--binary") + git("diff", "--binary");
  const untracked = git("ls-files", "--others", "--exclude-standard", "-z")
    .split("\0")
    .filter(Boolean);
  if (diff === "" && untracked.length === 0) return { kind: "none" };
  const contents = untracked.length === 0 ? "" : git("hash-object", "--", ...untracked);
  const fingerprint = createHash("sha256")
    .update([diff, ...untracked, contents].join("\0"))
    .digest("hex");
  return { kind: "known", fingerprint };
}

export function changesSinceHead(): Changes {
  try {
    return readChanges();
  } catch (error) {
    if (!(error instanceof Error)) throw error;
    return { kind: "unreadable", reason: error.message.split("\n")[0] ?? "" };
  }
}
