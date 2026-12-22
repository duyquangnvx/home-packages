import type { Plugin } from "@oxlint/plugins";

import { noComments } from "./lib/no-comments.ts";

const plugin: Plugin = {
  meta: { name: "repo-check" },
  rules: { "no-comments": noComments },
};

export default plugin;
