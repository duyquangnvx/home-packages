import type { z } from "zod";

function valueOf(text: string, source: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`expected ${source} to be JSON, got ${text.length} other characters`, {
      cause: error,
    });
  }
}

/** Reads JSON from outside the process, or throws an error that names `source` and what does not match. */
export function parseJson<T>(schema: z.ZodType<T>, text: string, source: string): T {
  const parsed = schema.safeParse(valueOf(text, source));
  if (parsed.success) return parsed.data;
  const mismatches = parsed.error.issues.map(({ path, message }) =>
    path.length === 0 ? message : `${path.join(".")}: ${message}`,
  );
  throw new Error(`expected ${source} to match its schema: ${mismatches.join("; ")}`, {
    cause: parsed.error,
  });
}
