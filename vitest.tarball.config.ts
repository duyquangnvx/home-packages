import { defineConfig } from "vitest/config";

const TIMEOUT_MS = 300_000;

export default defineConfig({
  test: {
    include: ["packages/*/tests/tarball/*.test.ts"],
    testTimeout: TIMEOUT_MS,
    hookTimeout: TIMEOUT_MS,
  },
});
