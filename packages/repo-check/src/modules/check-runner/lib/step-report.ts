import type { Children } from "./children.ts";

export type StepReport = {
  readonly args: readonly string[];
  readonly failures: (children: Children) => Promise<readonly string[]>;
};

export const NO_REPORT: StepReport = { args: [], failures: async () => [] };
