import { oxlintConfig } from "./packages/repo-check/src/modules/oxlint-config/index.ts";

export default oxlintConfig({
  overrides: [{ files: ["packages/*/tests/**"], rules: { "no-restricted-properties": "off" } }],
});
