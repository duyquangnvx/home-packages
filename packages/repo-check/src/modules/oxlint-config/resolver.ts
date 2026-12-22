import { statSync } from "node:fs";
import { dirname, extname, resolve as resolvePath } from "node:path";

const SOURCES_OF: Readonly<Record<string, readonly string[]>> = {
  ".js": [".ts", ".tsx"],
  ".jsx": [".tsx"],
  ".mjs": [".mts"],
  ".cjs": [".cts"],
};

type Resolved = { readonly found: true; readonly path: string } | { readonly found: false };

const isFile = (path: string): boolean =>
  statSync(path, { throwIfNoEntry: false })?.isFile() ?? false;

/** The version of the eslint-plugin-import resolver interface that `resolve` follows. */
export const interfaceVersion = 2;

/** Finds the TypeScript source that a relative specifier names by its emitted file. */
export function resolve(specifier: string, importer: string): Resolved {
  if (!/^\.{1,2}\//u.test(specifier)) return { found: false };
  const emitted = extname(specifier);
  const stem = resolvePath(dirname(importer), specifier.slice(0, -emitted.length));
  const path = (SOURCES_OF[emitted] ?? []).map((source) => `${stem}${source}`).find(isFile);
  return path === undefined ? { found: false } : { found: true, path };
}
