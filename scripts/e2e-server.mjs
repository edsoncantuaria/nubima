// Boots the DataJud double plus the app for Playwright/screenshots.
import { spawn } from "node:child_process";
import { startMockDataJud } from "./mock-datajud.mjs";

const port = Number(process.env.PORT ?? 8893);
const mockPort = Number(process.env.MOCK_DATAJUD_PORT ?? 8899);
await startMockDataJud(mockPort);

const app = spawn("node", ["--import", "tsx", "server/index.ts"], {
  env: {
    ...process.env,
    PORT: String(port),
    NUBIMA_DB: process.env.NUBIMA_DB ?? "/tmp/nubima-e2e.db",
    DATAJUD_API_KEY: "test-key",
    DATAJUD_BASE_URL: `http://127.0.0.1:${mockPort}`,
    STRIPE_SECRET_KEY: "sk_test_e2e",
    STRIPE_WEBHOOK_SECRET: "whsec_e2e",
    STRIPE_API_BASE: `http://127.0.0.1:${mockPort}`,
    APP_URL: `http://127.0.0.1:${port}`,
  },
  stdio: "inherit",
});
app.on("exit", (code) => process.exit(code ?? 0));
process.on("SIGTERM", () => app.kill("SIGTERM"));
process.on("SIGINT", () => app.kill("SIGINT"));
