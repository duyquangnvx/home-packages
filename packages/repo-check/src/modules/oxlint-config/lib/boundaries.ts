import type { DependenciesPolicy } from "eslint-plugin-boundaries";
import type { OxlintConfig } from "oxlint";

export const settingsWith = (
  emittedFileResolver: string,
): NonNullable<OxlintConfig["settings"]> => ({
  "import/resolver": {
    node: { extensions: [".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs", ".json"] },
    [emittedFileResolver]: {},
  },
  "boundaries/elements": [
    {
      type: "module",
      pattern: "**/src/modules/*",
      capture: ["path", "name"],
      partialMatch: false,
    },
  ],
  "boundaries/files": [
    {
      pattern: ["**/src/modules/*/tests/**", "**/src/modules/**/*.test.{ts,tsx}"],
      category: "test",
    },
    { pattern: "**", category: "code" },
  ],
});

const everySpecifierOf = (name: string): readonly string[] => [
  name,
  `${name}/**`,
  `node:${name}`,
  `node:${name}/**`,
];

export const policiesOf = (
  owners: Readonly<Record<string, readonly string[]>>,
): readonly DependenciesPolicy[] =>
  Object.entries(owners).flatMap(([owner, packages]) => {
    const source = packages.flatMap(everySpecifierOf);
    return [
      {
        disallow: { dependency: { source } },
        message: `Only the ${owner} Module, src/modules/${owner}/, imports ${packages.join(", ")}. Call its Entry point, and export there what is missing.`,
      },
      {
        from: { element: { type: "module", captured: { name: owner } } },
        allow: { dependency: { source } },
      },
    ];
  });

export const GENERIC_POLICIES: readonly DependenciesPolicy[] = [
  {
    disallow: { to: { element: { type: "module", fileInternalPath: "*/**" } } },
    message:
      "Import the {{to.element.captured.name}} Module only through an Entry point, a file at src/modules/{{to.element.captured.name}}/; its subfolders are private. Export what callers need from an Entry point.",
  },
  { allow: { dependency: { relationship: { to: "internal" } } } },
  {
    disallow: { to: { file: { categories: "test" } } },
    message:
      "Only tests import a tests/ folder. Move what this code needs into the Module's lib/ and export it from an Entry point.",
  },
  {
    from: { file: { categories: "test" } },
    disallow: { to: { element: { type: "module", fileInternalPath: "*/**" } } },
    message:
      "Tests import only Entry points, the files at a Module's root, of any Module and their own Module's tests/ fixtures; lib/ and other Modules' tests/ are private. Test through the Entry point callers use.",
  },
  {
    from: { file: { categories: "test" } },
    allow: {
      to: {
        element: {
          type: "module",
          captured: { name: "{{from.element.captured.name}}" },
          fileInternalPath: "tests/**",
        },
      },
    },
  },
];
