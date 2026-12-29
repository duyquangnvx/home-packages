import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    maxWorkers: 4,
    testTimeout: 60_000,
    include: ["tests/*.test.ts", "packages/*/tests/**/*.test.ts"],
    exclude: [...configDefaults.exclude, "packages/*/tests/tarball/**"],
  },
});
