import { realpathSync } from "node:fs";
import { join, resolve } from "node:path";

import { typescriptFiles } from "../repo-files/index.ts";
import { check } from "./lib/tsc.ts";

const USAGE = "usage: repo-check-types [--except=<glob>]... [<tsconfig>...]";
const EXCEPT = "--except=";
const DEFAULT_TSCONFIG = "tsconfig.json";
const FAILED_EXIT = 1;
const USAGE_EXIT = 2;
const PATHS_IGNORE_CASE = process.platform === "win32";

function keyOf(path: string): string {
  const key = resolve(path).replaceAll("\\", "/");
  return PATHS_IGNORE_CASE ? key.toLowerCase() : key;
}

/** Typechecks `args`' tsconfigs in the current folder, and fails on a TypeScript file none of them reads. */
export function checkTypes(args: readonly string[]): number {
  const except = args.filter((arg) => arg.startsWith(EXCEPT));
  const unknown = args.filter((arg) => arg.startsWith("-") && !arg.startsWith(EXCEPT));
  if (unknown.length > 0) {
    process.stderr.write(`repo-check-types: unknown option ${unknown.join(", ")}\n${USAGE}\n`);
    return USAGE_EXIT;
  }
  const given = args.filter((arg) => !arg.startsWith("-"));
  const dir = realpathSync.native(process.cwd());
  const checked = (given.length === 0 ? [DEFAULT_TSCONFIG] : given).map((tsconfig) =>
    check(tsconfig, dir),
  );
  const read = new Set(checked.flatMap(({ filesRead }) => filesRead.map(keyOf)));
  const unread = typescriptFiles(
    dir,
    except.map((arg) => arg.slice(EXCEPT.length)),
  ).filter((file) => !read.has(keyOf(join(dir, file))));

  const messages = [
    ...checked.flatMap((config) => config.messages),
    ...unread.map(
      (file) =>
        `${file}: no tsconfig given to repo-check-types reads this file, so nothing checks its types. Cover it with an include, name its tsconfig in the script, or leave it out with ${EXCEPT}<glob>.`,
    ),
  ];
  if (messages.length > 0) process.stdout.write(`${messages.join("\n")}\n`);
  return unread.length === 0 && checked.every(({ passed }) => passed) ? 0 : FAILED_EXIT;
}
