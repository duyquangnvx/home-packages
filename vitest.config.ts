import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    maxWorkers: 4,
    testTimeout: 60_000,
    include: ["packages/*/tests/**/*.test.ts"],
    exclude: [...configDefaults.exclude, "packages/*/tests/tarball/**"],
  },
});
