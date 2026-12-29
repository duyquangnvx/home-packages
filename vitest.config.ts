import { configDefaults, defineConfig } from "vitest/config";

const TIMEOUT_MS = 60_000;

export default defineConfig({
  test: {
    maxWorkers: 4,
    testTimeout: TIMEOUT_MS,
    hookTimeout: TIMEOUT_MS,
    include: ["tests/*.test.ts", "packages/*/tests/**/*.test.ts"],
    exclude: [...configDefaults.exclude, "packages/*/tests/tarball/**"],
  },
});
