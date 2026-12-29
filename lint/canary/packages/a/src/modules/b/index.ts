// oxlint-disable-next-line no-restricted-globals
export const read = (text: string): unknown => JSON.parse(text);

// oxlint-disable-next-line typescript/no-unsafe-type-assertion
export const asText = (value: unknown): string => value as string;

// oxlint-disable-next-line no-magic-numbers
export const usageExit = (): number => 2;
