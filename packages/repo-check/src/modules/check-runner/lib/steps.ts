import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { z } from "zod";

import { parseJson } from "../../json-input/index.ts";

const USAGE = "usage: repo-check <package script> [<package script> ...]";

const manifestSchema = z.object({ scripts: z.record(z.string(), z.string()).default({}) });

export type Step = { readonly name: string; readonly script: string };

export type StepsResult =
  | { readonly ok: true; readonly steps: readonly Step[] }
  | { readonly ok: false; readonly reason: string };

export function findSteps(names: readonly string[], dir: string): StepsResult {
  const file = join(dir, "package.json");
  if (!existsSync(file)) return { ok: false, reason: `expected a package.json in ${dir}` };
  const { scripts } = parseJson(manifestSchema, readFileSync(file, "utf8"), file);
  const available = `Scripts in ${file}: ${Object.keys(scripts).join(", ") || "none"}`;
  if (names.length === 0) {
    return { ok: false, reason: `expected at least one step\n${USAGE}\n${available}` };
  }
  const steps = names.flatMap((name) => {
    const script = Object.hasOwn(scripts, name) ? scripts[name] : undefined;
    return script === undefined ? [] : [{ name, script }];
  });
  const unknown = names.filter((name) => !Object.hasOwn(scripts, name));
  if (unknown.length > 0) {
    return {
      ok: false,
      reason: `expected each step to be a package script, got ${unknown.join(", ")}\n${USAGE}\n${available}`,
    };
  }
  return { ok: true, steps };
}
