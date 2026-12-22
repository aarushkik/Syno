import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": import.meta.dirname } },
  test: { include: ["tests/{unit,provider}/**/*.test.ts"], exclude: process.env.TEST_PROVIDER ? [] : ["tests/provider/**"] },
});
