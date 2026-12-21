import { Hono } from "hono";
import { datajudConfigured } from "./datajud.js";
import { smtpConfigured } from "./providers.js";
import {
  err, jsonBody, rateLimited, registerAuthAndOffice, requireUser, str, type ServerDeps,
} from "./auth.js";
import { registerClients } from "./clients.js";
import { registerCasesAndAlerts } from "./cases.js";
import { registerDeadlines } from "./deadlines.js";
import { registerBilling } from "./billing.js";
import { PLANS } from "../shared/core.js";

export const app = new Hono();

app.get("/api/health", (c) => c.json({ ok: true, app: "nubima" }));
app.get("/api/config", (c) => c.json({
  datajudConfigured: datajudConfigured(),
  smtpConfigured: smtpConfigured(),
  providers: {
    stripe: Boolean(process.env.STRIPE_SECRET_KEY),
    mercadopago: Boolean(process.env.MERCADO_PAGO_ACCESS_TOKEN),
  },
  plans: PLANS,
}));

const deps: ServerDeps = { requireUser, err, rateLimited, jsonBody, str };

registerAuthAndOffice(app);
registerClients(app, deps);
registerCasesAndAlerts(app, deps);
registerDeadlines(app, deps);
registerBilling(app, deps);
