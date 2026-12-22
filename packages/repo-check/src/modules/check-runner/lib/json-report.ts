import type { z } from "zod";

function parseJson(text: string, source: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`expected a JSON report from ${source}, got ${text.length} other characters`, {
      cause: error,
    });
  }
}

export function parseReport<T>(schema: z.ZodType<T>, text: string, source: string): T {
  const parsed = schema.safeParse(parseJson(text, source));
  if (parsed.success) return parsed.data;
  const [issue] = parsed.error.issues;
  const where =
    issue === undefined
      ? ""
      : ` to have ${issue.path.filter((key) => typeof key === "string").join(".")} (${issue.message})`;
  throw new Error(`expected the JSON report from ${source}${where}`, { cause: parsed.error });
}
