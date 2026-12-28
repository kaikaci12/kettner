import { defineConfig } from "vitest/config";
import { config } from "dotenv";

config({ path: [".env.local", ".env"], quiet: true });

export default defineConfig({
  test: {
    globalSetup: ["tests/api/setup.ts"],
    include: ["tests/{unit,api}/**/*.test.ts"],
    testTimeout: 30000,
    hookTimeout: 30000,
  },
});
