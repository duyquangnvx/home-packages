import type { OxlintConfig } from "oxlint";

const MAX_LINES = 500;

export const BASE_RULES: NonNullable<OxlintConfig["rules"]> = {
  "repo-check/no-comments": ["error", { allowlist: "lint/allowed-comments.json" }],
  "repo-check/real-file-name": "error",
  "max-lines": ["error", { max: MAX_LINES }],
  "typescript/no-explicit-any": "error",
  "typescript/no-unsafe-assignment": "error",
  "typescript/no-unsafe-member-access": "error",
  "typescript/no-unsafe-call": "error",
  "typescript/no-unsafe-return": "error",
  "typescript/no-unsafe-argument": "error",
  "typescript/ban-ts-comment": [
    "error",
    { "ts-expect-error": "allow-with-description", "ts-ignore": true },
  ],
  "typescript/no-unnecessary-type-parameters": "error",
  "no-empty": ["error", { allowEmptyCatch: false }],
  "preserve-caught-error": ["error", { requireCatchParameter: true }],
  "vitest/no-disabled-tests": "error",
  "vitest/no-focused-tests": "error",
  "no-console": "error",
  "typescript/no-floating-promises": "error",
  "typescript/switch-exhaustiveness-check": "error",
  "typescript/only-throw-error": "error",
  "typescript/consistent-return": "off",
};

export const BASE_OVERRIDES: NonNullable<OxlintConfig["overrides"]> = [
  { files: ["**/src/modules/**"], rules: { "import/no-cycle": "error" } },
];
