export type StepReport = {
  readonly args: readonly string[];
  readonly failures: () => readonly string[];
};

export const NO_REPORT: StepReport = { args: [], failures: () => [] };
