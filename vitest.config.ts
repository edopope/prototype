import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Unit tests for domain logic and seed data (src/**/*.test.ts). E2E tests stay in e2e/ (Playwright).
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    testTimeout: 60_000,
    server: { deps: { inline: ["@credigit/web-ui"] } },
  },
});
