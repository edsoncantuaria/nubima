import { defineConfig } from "vitest/config";
export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    env: {
      NUBIMA_DB: ":memory:",
      DATAJUD_API_KEY: "test-key",
      DATAJUD_BASE_URL: "http://127.0.0.1:8899",
    },
  },
});
