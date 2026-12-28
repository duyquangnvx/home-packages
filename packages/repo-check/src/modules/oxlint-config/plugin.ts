import type { Plugin } from "@oxlint/plugins";

import { noComments } from "./lib/no-comments.ts";
import { realFileName } from "./lib/real-file-name.ts";

const plugin: Plugin = {
  meta: { name: "repo-check" },
  rules: { "no-comments": noComments, "real-file-name": realFileName },
};

export default plugin;
