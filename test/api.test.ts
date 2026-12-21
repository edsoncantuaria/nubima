import { createHmac } from "node:crypto";
import { createServer, type Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { app } from "../server/app";
import { run } from "../server/db";

const PNG_1PX = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=",
  "base64",
);
const NUMERO = "1002345-73.2024.8.26.0100";

let mock: Server;
let calls = 0;

beforeAll(async () => {
  mock = createServer((req, res) => {
    if (req.headers.authorization !== "APIKey test-key") {
      res.writeHead(401).end("{}");
      return;
    }
    req.on("data", () => undefined);
    req.on("end", () => {
      calls += 1;
      const movimentos = [
        { codigo: 11, nome: "Conclusos para decisão", dataHora: "2026-11-28T09:05:00.000Z",
          complementosTabelados: [] },
      ];
      if (calls >= 3) {
        movimentos.push({ codigo: 51, nome: "Juntada de petição",
          dataHora: "2026-12-10T14:32:00.000Z", complementosTabelados: [] });
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({
        hits: { hits: [{ _source: {
          numeroProcesso: "10023457320248260100",
          classe: { nome: "Procedimento Comum Cível" },
          assuntos: [{ nome: "Indenização por Dano Material" }],
          orgaoJulgador: { nome: "2ª Vara Cível da Comarca da Capital" },
          dataAjuizamento: "2024-03-14T00:00:00.000Z",
          grau: "G1", formato: { nome: "Eletrônico" }, sistema: { nome: "e-SAJ" },
          nivelSigilo: 0,
          partes: [
            { polo: "ATIVO", nome: "Marina Duarte Exemplo", advogados: [] },
            { polo: "PASSIVO", nome: "Construtora Horizonte Exemplo LTDA", advogados: [] },
          ],
          movimentos,
        } }] },
      }));
    });
  });
  await new Promise<void>((resolve) => mock.listen(8899, "127.0.0.1", resolve));
});
afterAll(async () => {
  await new Promise<void>((resolve) => mock.close(() => resolve()));
});

let cookie = "";
async function call(path: string, init: RequestInit = {}, useCookie = true) {
  const res = await app.request(path, {
    ...init,
    headers: { ...(init.headers ?? {}), ...(useCookie && cookie ? { cookie } : {}) },
  });
  const setCookie = res.headers.get("set-cookie");
  if (setCookie && useCookie) cookie = setCookie.split(";")[0] as string;
  const text = await res.text();
  let body: Record<string, unknown> = {};
  try { body = JSON.parse(text) as Record<string, unknown>; } catch { body = { text }; }
  return { status: res.status, body, headers: res.headers, text };
}
const jsonInit = (body: unknown, method = "POST"): RequestInit => ({
  method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
});

describe("fluxo completo da API", () => {
  it("cadastro, escritório com logo, consulta, acompanhamento e alerta", async () => {
    const reg = await call("/api/auth/register", jsonInit({
      name: "Advogada Exemplo", email: "teste@nubima.example.com", password: "senha-forte-123",
    }));
    expect(reg.status).toBe(201);
    expect(reg.headers.get("set-cookie")).toContain("HttpOnly");

    const form = new FormData();
    form.set("name", "Duarte Advocacia Exemplo");
    form.set("document", "11222333000181");
    form.set("logo", new File([PNG_1PX], "logo.png", { type: "image/png" }));
    const company = await call("/api/companies", { method: "POST", body: form });
    expect(company.status).toBe(201);
    const companyId = (company.body["company"] as { id: number }).id;
    const logo = await app.request(`/api/companies/${companyId}/logo`, { headers: { cookie } });
    expect(logo.status).toBe(200);
    expect(logo.headers.get("content-type")).toBe("image/png");

    const badForm = new FormData();
    badForm.set("name", "Outro");
    badForm.set("logo", new File(["não é imagem"], "logo.png", { type: "image/png" }));
    const bad = await call("/api/companies", { method: "POST", body: badForm });
    expect(bad.status).toBe(400);
    expect(bad.body["error"]).toBe("logo-invalid");

    const invalid = await call("/api/cases/search", jsonInit({ numero: "1002345-67.2024.8.26.0100" }));
    expect(invalid.status).toBe(400);
    expect(invalid.body["error"]).toBe("cnj-invalid");

    const search = await call("/api/cases/search", jsonInit({ numero: NUMERO }));
    expect(search.status).toBe(200);
    const preview = search.body["case"] as { classe: string; tribunalAlias: string };
    expect(preview.classe).toBe("Procedimento Comum Cível");
    expect(preview.tribunalAlias).toBe("tjsp");

    const saved = await call("/api/cases", jsonInit({ numero: NUMERO }));
    expect(saved.status).toBe(201);
    const savedCase = saved.body["case"] as { id: number; movimentos: unknown[] };
    expect(savedCase.movimentos).toHaveLength(1);

    const list = await call("/api/cases");
    expect((list.body["cases"] as unknown[]).length).toBe(1);

    // third DataJud call brings a new movement -> alert stays pending (no SMTP)
    const refresh = await call(`/api/cases/${savedCase.id}/refresh`, jsonInit({}));
    expect(refresh.status).toBe(200);
    expect(refresh.body["newMovements"]).toBe(1);
    const alerts = await call("/api/alerts");
    const alertList = alerts.body["alerts"] as { status: string; message: string }[];
    expect(alertList).toHaveLength(1);
    expect(alertList[0]?.status).toBe("pending");
    expect(alerts.body["smtpConfigured"]).toBe(false);

    const patched = await call(`/api/cases/${savedCase.id}`,
      jsonInit({ note: "Cobrar manifestação do cliente", tag: "prazo" }, "PATCH"));
    expect(patched.status).toBe(200);
    expect((patched.body["case"] as { tag: string }).tag).toBe("prazo");

    const csv = await call("/api/cases/export.csv");
    expect(csv.status).toBe(200);
    expect(csv.text).toContain("1002345-73.2024.8.26.0100");
    expect(csv.headers.get("content-disposition")).toContain("nubima-processos.csv");

    const archived = await call(`/api/cases/${savedCase.id}`,
      jsonInit({ archived: true }, "PATCH"));
    expect((archived.body["case"] as { archived: boolean }).archived).toBe(true);
    const activeList = await call("/api/cases");
    expect((activeList.body["cases"] as unknown[]).length).toBe(0);
  });

  it("autorização por dono e erros claros sem provedor/SMTP", async () => {
    const other = await call("/api/auth/register", jsonInit({
      name: "Outro Exemplo", email: "outro@nubima.example.com", password: "senha-forte-456",
    }), false);
    expect(other.status).toBe(201);
    const otherCookie = (other.headers.get("set-cookie") ?? "").split(";")[0] as string;
    const stolen = await app.request("/api/cases/1", { headers: { cookie: otherCookie } });
    expect(stolen.status).toBe(404);

    const anon = await app.request("/api/cases");
    expect(anon.status).toBe(401);

    const checkout = await call("/api/billing/checkout", jsonInit({
      plan: "escritorio", provider: "mercadopago", installments: 3, amountCents: 5950,
    }));
    expect(checkout.status).toBe(503);
    expect(checkout.body["error"]).toBe("provider-not-configured");

    const forgot = await call("/api/auth/forgot", jsonInit({ email: "teste@nubima.example.com" }));
    expect(forgot.status).toBe(503);
    expect(forgot.body["error"]).toBe("smtp-not-configured");
  });

  it("webhook Stripe assinado quita parcial e ativa o plano", async () => {
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_test";
    const subId = run(
      `INSERT INTO subscriptions (user_id, plan, status, provider, installments, total_cents, paid_cents, created_at)
       VALUES (1, 'essencial', 'partial', 'stripe', 2, 4900, 2450, ?)`,
      new Date().toISOString());
    const payload = JSON.stringify({
      type: "checkout.session.completed",
      data: { object: { client_reference_id: String(subId), amount_total: 2450, payment_status: "paid" } },
    });
    const t = Math.floor(Date.now() / 1000);
    const sig = createHmac("sha256", "whsec_test").update(`${t}.${payload}`).digest("hex");
    const badHook = await app.request("/api/webhooks/stripe", {
      method: "POST", headers: { "stripe-signature": `t=${t},v1=${"0".repeat(64)}` }, body: payload,
    });
    expect(badHook.status).toBe(400);
    const hook = await app.request("/api/webhooks/stripe", {
      method: "POST", headers: { "stripe-signature": `t=${t},v1=${sig}` }, body: payload,
    });
    expect(hook.status).toBe(200);
    const billing = await call("/api/billing");
    expect(billing.body["plan"]).toBe("essencial");
    const subs = billing.body["subscriptions"] as { status: string; paidCents: number }[];
    expect(subs[0]?.status).toBe("paid");
    expect(subs[0]?.paidCents).toBe(4900);
    delete process.env.STRIPE_WEBHOOK_SECRET;
  });
});
