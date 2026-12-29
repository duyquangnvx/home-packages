import { oxlintConfig } from "./packages/repo-check/src/modules/oxlint-config/index.ts";

const SOURCES = "**/packages/*/src/modules/**";
const TESTS = "**/packages/*/tests/**";

export default oxlintConfig({
  policies: [
    {
      from: { file: { path: TESTS } },
      disallow: { to: { element: { type: "module" } } },
      message:
        "Test through what a consumer calls: a command, with runBin, or the Oxlint config, the one Module consumers import.",
    },
    {
      from: { file: { path: TESTS } },
      allow: {
        to: {
          element: {
            type: "module",
            captured: { name: "oxlint-config" },
            fileInternalPath: "*",
          },
        },
      },
    },
    {
      from: { file: { path: TESTS } },
      disallow: { dependency: { source: "vitest", specifiers: "vi" } },
      message: "Start the real tool in a temporary repo, with tempRepo, instead of mocking it.",
    },
  ],
  rules: { "typescript/no-unsafe-type-assertion": "error" },
  overrides: [
    { files: [TESTS], rules: { "no-restricted-properties": "off" } },
    {
      files: [SOURCES],
      rules: {
        "no-magic-numbers": ["error", { ignore: [-1, 0, 1], enforceConst: true }],
        "no-restricted-globals": [
          "error",
          {
            name: "JSON",
            message:
              "Read JSON with parseJson from src/modules/json-input/, which takes a schema and names the source in its error.",
          },
        ],
      },
    },
    {
      files: ["packages/*/src/modules/json-input/**"],
      rules: { "no-restricted-globals": "off" },
    },
  ],
});
