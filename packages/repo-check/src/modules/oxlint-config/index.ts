import { extname } from "node:path";
import { fileURLToPath } from "node:url";

import type { DependenciesPolicy } from "eslint-plugin-boundaries";
import type { OxlintConfig } from "oxlint";

import { GENERIC_POLICIES, policiesOf, settingsWith } from "./lib/boundaries.ts";
import { guardProcess } from "./lib/process-guard.ts";
import { BASE_OVERRIDES, BASE_RULES } from "./lib/rules.ts";

/**
 * `owners` names, by Module, the packages and Node built-ins that only this Module imports. `policies`
 * say which Modules may import which; they follow the generic policies and the owners, and the last one
 * that matches wins. `rules` replace base rules of the same name, but the entries that guard `process`
 * stay until a rule is `off`, and `overrides` follow the base ones. `jsPlugins` load beside the base
 * ones, and `ignorePatterns` name files Oxlint skips.
 */
export type OxlintConfigOptions = {
  readonly owners?: Readonly<Record<string, readonly string[]>>;
  readonly policies?: readonly DependenciesPolicy[];
  readonly rules?: NonNullable<OxlintConfig["rules"]>;
  readonly overrides?: NonNullable<OxlintConfig["overrides"]>;
  readonly jsPlugins?: NonNullable<OxlintConfig["jsPlugins"]>;
  readonly ignorePatterns?: readonly string[];
};

const pathOf = (specifier: string): string => fileURLToPath(import.meta.resolve(specifier));

const EXTENSION = extname(import.meta.url);
const PLUGIN = pathOf(`./plugin${EXTENSION}`);
const RESOLVER = pathOf(`./resolver${EXTENSION}`);
const BOUNDARIES = pathOf("eslint-plugin-boundaries");

/**
 * Builds the shared Oxlint config, to export from `oxlint.config.ts` or to set as `lint` in a Vite+
 * `vite.config.ts`.
 */
export function oxlintConfig({
  owners = {},
  policies = [],
  rules = {},
  overrides = [],
  jsPlugins = [],
  ignorePatterns = [],
}: OxlintConfigOptions = {}): OxlintConfig {
  const guarded = guardProcess(rules, overrides);
  return {
    plugins: ["typescript", "unicorn", "oxc", "import", "vitest", "node"],
    jsPlugins: [PLUGIN, BOUNDARIES, ...jsPlugins],
    ignorePatterns: [...ignorePatterns],
    categories: { correctness: "error", suspicious: "error" },
    options: { typeAware: true, reportUnusedDisableDirectives: "error" },
    settings: settingsWith(RESOLVER),
    rules: {
      ...BASE_RULES,
      "boundaries/dependencies": [
        "error",
        {
          default: "allow",
          checkInternals: true,
          checkAllOrigins: true,
          policies: [...GENERIC_POLICIES, ...policiesOf(owners), ...policies],
        },
      ],
      ...guarded.rules,
    },
    overrides: [...BASE_OVERRIDES, ...guarded.overrides],
  };
}
