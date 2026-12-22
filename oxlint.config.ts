import { oxlintConfig } from "./packages/repo-check/src/modules/oxlint-config/index.ts";

export default oxlintConfig({
  overrides: [{ files: ["packages/*/tests/**"], rules: { "node/no-process-env": "off" } }],
});
