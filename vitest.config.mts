import path from "node:path";
import { defineConfig } from "vitest/config";
const alias = { "@": path.resolve(import.meta.dirname, "src"), "server-only": path.resolve(import.meta.dirname, "tests/empty.ts") };
export default defineConfig({
  resolve: { alias },
  test: {
    projects: [
      { resolve: { alias }, test: { name: "unit", include: ["tests/unit/**/*.test.ts"] } },
      // These talk to a real Postgres, one file at a time, in a database whose name ends in "_test".
      { resolve: { alias }, test: { name: "integration", include: ["tests/integration/**/*.test.ts"], globalSetup: "tests/integration/setup.ts", setupFiles: "tests/integration/env.ts", fileParallelism: false, server: { deps: { inline: [/next-auth/, /@auth\/core/] } }, testTimeout: 20_000, hookTimeout: 40_000 } },
    ],
  },
});
