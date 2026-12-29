import { describe, expect, it } from "vitest";

import { lint, lintRepo } from "./support/lint-repo.ts";

describe("what guards process, in a repo that sets the same rules", () => {
  const READS = {
    "src/env.ts": "export const x = process.env.X;\n",
    "src/import.ts": 'export { argv } from "node:process";\n',
    "src/now.ts": "export const now = Date.now();\n",
    "src/fs.ts": 'export { readFileSync } from "node:fs";\n',
    "src/pattern.ts": 'export { z } from "zod/v4";\n',
    "src/modules/env/index.ts":
      'export { argv } from "node:process";\nexport const env = { ...process.env, now: Date.now() };\n',
  };
  const PROPERTY = "eslint(no-restricted-properties)";
  const IMPORT = "eslint(no-restricted-imports)";
  const OWN_RULES = `{
    "no-restricted-properties": ["error", { object: "Date", property: "now" }],
    "no-restricted-imports": ["error", { paths: ["node:fs"], patterns: ["zod/*"] }],
  }`;
  const GUARDED = [
    `src/env.ts ${PROPERTY}`,
    `src/fs.ts ${IMPORT}`,
    `src/import.ts ${IMPORT}`,
    `src/modules/env/index.ts ${PROPERTY}`,
    `src/now.ts ${PROPERTY}`,
    `src/pattern.ts ${IMPORT}`,
  ];

  it.each([
    {
      name: "stays beside its entries, which hold in the env Module too",
      options: `{ rules: ${OWN_RULES} }`,
      reports: GUARDED,
    },
    {
      name: "stays beside its entries in an override",
      options: `{ overrides: [{ files: ["src/**"], rules: ${OWN_RULES} }] }`,
      reports: GUARDED,
    },
    {
      name: "stays when it sets only the severity",
      options: `{ rules: { "no-restricted-properties": "warn", "no-restricted-imports": ["warn"] } }`,
      reports: [`src/env.ts ${PROPERTY}`, `src/import.ts ${IMPORT}`],
    },
    {
      name: "gives way to its entry of the same name, and still leaves the env Module alone",
      options: `{ rules: {
        "no-restricted-properties": ["error", { object: "process", property: "env" }],
        "no-restricted-imports": ["error", { paths: [{ name: "node:process", importNames: ["env"] }] }],
      } }`,
      reports: [`src/env.ts ${PROPERTY}`],
    },
    {
      name: "goes once it turns the rules off, also where an override turns them on",
      options: `{
        rules: { "no-restricted-properties": "off", "no-restricted-imports": "off" },
        overrides: [{ files: ["src/**"], rules: ${OWN_RULES} }],
      }`,
      reports: [
        `src/fs.ts ${IMPORT}`,
        `src/modules/env/index.ts ${PROPERTY}`,
        `src/now.ts ${PROPERTY}`,
        `src/pattern.ts ${IMPORT}`,
      ],
    },
  ])("$name", async ({ options, reports }) => {
    expect(await lint(lintRepo(READS, options))).toEqual(reports);
  });
});
