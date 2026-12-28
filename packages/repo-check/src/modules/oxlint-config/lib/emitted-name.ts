import { statSync } from "node:fs";
import { dirname, extname, resolve } from "node:path";

const SOURCES_OF: Readonly<Record<string, readonly string[]>> = {
  ".js": [".ts", ".tsx"],
  ".jsx": [".tsx"],
  ".mjs": [".mts"],
  ".cjs": [".cts"],
};

const isFile = (path: string): boolean =>
  statSync(path, { throwIfNoEntry: false })?.isFile() ?? false;

export function sourceEmittedAs(specifier: string, importer: string): string | undefined {
  if (!/^\.{1,2}\//u.test(specifier)) return undefined;
  const emitted = extname(specifier);
  const stem = resolve(dirname(importer), specifier.slice(0, -emitted.length));
  return (SOURCES_OF[emitted] ?? []).map((source) => `${stem}${source}`).find(isFile);
}

export const namesAFile = (specifier: string, importer: string): boolean =>
  isFile(resolve(dirname(importer), specifier));
