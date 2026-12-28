import { sourceEmittedAs } from "./lib/emitted-name.ts";

type Resolved = { readonly found: true; readonly path: string } | { readonly found: false };

/** The version of the eslint-plugin-import resolver interface that `resolve` follows. */
export const interfaceVersion = 2;

/** Finds the TypeScript source that a relative specifier names by its emitted file. */
export function resolve(specifier: string, importer: string): Resolved {
  const path = sourceEmittedAs(specifier, importer);
  return path === undefined ? { found: false } : { found: true, path };
}
