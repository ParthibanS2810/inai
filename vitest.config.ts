import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    env: {
      APP_URL: "http://localhost:3000",
      DATABASE_URL: "postgresql://inai:inai@localhost:5432/inai",
      REDIS_URL: "redis://localhost:6379",
      ENCRYPTION_KEY: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
      BETTER_AUTH_SECRET: "test-secret-for-vitest-only-32-chars-min",
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
