import { createHmac } from "node:crypto";
import { createServer, type Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { app } from "../server/app";
import { one, run } from "../server/db";
import { addDaysYmd, todayYmd } from "../shared/core";

const PNG_1PX = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=",
  "base64",
);
const NUMERO = "10023457320248260100";
let mock: Server;
let calls = 0;

beforeAll(async () => {
  process.env.DATAJUD_BASE_URL = "http://127.0.0.1:8897";
  mock = createServer((_req, res) => {
    _req.on("data", () => undefined);
    _req.on("end", () => {
      calls += 1;
      const movimentos = [{ codigo: 11, nome: "Conclusos para decisão", dataHora: "2026-11-28T09:05:00.000Z", complementosTabelados: [] }];
      if (calls >= 2) movimentos.push({ codigo: 51, nome: "Juntada de petição", dataHora: "2026-12-10T14:32:00.000Z", complementosTabelados: [] });
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ hits: { hits: [{ _source: {
        numeroProcesso: NUMERO, classe: { nome: "Procedimento Comum Cível" }, assuntos: [], orgaoJulgador: { nome: "2ª Vara" },
        dataAjuizamento: "2024-03-14T00:00:00.000Z", grau: "G1", nivelSigilo: 0, partes: [], movimentos,
      } }] } }));
    });
  });
  await new Promise<void>((resolve) => mock.listen(8897, "127.0.0.1", resolve));
});
afterAll(async () => { await new Promise<void>((resolve) => mock.close(() => resolve())); });

class Session {
  cookie = "";
  async call(path: string, init: RequestInit = {}) {
    const res = await app.request(path, { ...init, headers: { ...(init.headers ?? {}), ...(this.cookie ? { cookie: this.cookie } : {}) } });
    const set = res.headers.get("set-cookie");
    if (set) this.cookie = set.split(";")[0] as string;
    const text = await res.text();
    let body: Record<string, unknown> = {};
    try { body = JSON.parse(text) as Record<string, unknown>; } catch { body = { text }; }
    return { status: res.status, body, text };
  }
  json(path: string, method: string, data: unknown) {
    return this.call(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
  }
  async register(email: string) {
    return this.json("/api/auth/register", "POST", { name: "Conta Exemplo", email, password: "senha-forte-123" });
  }
}

function photoForm(name: string, bytes: Buffer): FormData {
  const form = new FormData();
  form.set("name", name);
  form.set("contact", "contato@exemplo.test");
  form.set("photo", new Blob([new Uint8Array(bytes)], { type: "image/png" }), "foto.png");
  return form;
}

describe("clientes, prazos, alertas e cobrança", () => {
  const owner = new Session();
  const other = new Session();
  let clientId = 0;
  let caseId = 0;

  it("cliente aceita foto válida, recusa arquivo que não é imagem e fica isolado por conta", async () => {
    await owner.register("dono@nubima.example.com");
    await other.register("outro@nubima.example.com");
    const bad = await owner.call("/api/clients", { method: "POST", body: photoForm("Marina Exemplo", Buffer.from("não é imagem")) });
    expect(bad.status).toBe(400);
    expect(bad.body["error"]).toBe("photo-invalid");
    const ok = await owner.call("/api/clients", { method: "POST", body: photoForm("Marina Exemplo", PNG_1PX) });
    expect(ok.status).toBe(201);
    clientId = ((ok.body["client"]) as { id: number; hasPhoto: boolean }).id;
    expect((ok.body["client"] as { hasPhoto: boolean }).hasPhoto).toBe(true);
    expect((await owner.call(`/api/clients/${clientId}/photo`)).status).toBe(200);
    expect((await other.call(`/api/clients/${clientId}/photo`)).status).toBe(404);
    expect((await other.json(`/api/clients/${clientId}`, "PUT", { name: "Invasor" })).status).toBe(404);
    const renamed = await owner.json(`/api/clients/${clientId}`, "PUT", { name: "Marina Duarte Exemplo", contact: "m@exemplo.test" });
    expect((renamed.body["client"] as { name: string }).name).toBe("Marina Duarte Exemplo");
  });

  it("processo vinculado ao cliente aparece na lista, no CSV e no backup", async () => {
    const saved = await owner.json("/api/cases", "POST", { numero: NUMERO, clientId });
    expect(saved.status).toBe(201);
    caseId = (saved.body["case"] as { id: number }).id;
    expect((saved.body["case"] as { clientName: string }).clientName).toBe("Marina Duarte Exemplo");
    expect((await other.json("/api/cases", "POST", { numero: NUMERO, clientId })).status).toBe(404);
    expect((await owner.call("/api/cases/export.csv")).text).toContain("Marina Duarte Exemplo");
    const clients = await owner.call("/api/clients");
    expect((clients.body["clients"] as { caseCount: number }[])[0]?.caseCount).toBe(1);
  });

  it("movimentação nova cria alerta pendente que vira prazo e fica resolvido", async () => {
    const refreshed = await owner.json(`/api/cases/${caseId}/refresh`, "POST", {});
    expect(refreshed.body["newMovements"]).toBe(1);
    const alerts = (await owner.call("/api/alerts")).body["alerts"] as { id: number; status: string; resolved: boolean }[];
    expect(alerts[0]?.status).toBe("pending");
    expect(alerts[0]?.resolved).toBe(false);
    const alertId = alerts[0]?.id ?? 0;
    expect((await other.json(`/api/alerts/${alertId}`, "PATCH", { resolved: true })).status).toBe(404);

    const past = await owner.json("/api/deadlines", "POST", { caseId, title: "Prazo vencido", dueDate: addDaysYmd(todayYmd(), -1) });
    expect(past.body["error"]).toBe("deadline-past");
    const created = await owner.json("/api/deadlines", "POST", { caseId, title: "Manifestar", dueDate: addDaysYmd(todayYmd(), 5), alertId });
    expect(created.status).toBe(201);
    const after = (await owner.call("/api/alerts")).body["alerts"] as { resolved: boolean }[];
    expect(after[0]?.resolved).toBe(true);
    const reopened = await owner.json(`/api/alerts/${alertId}`, "PATCH", { resolved: false });
    expect((reopened.body["alert"] as { resolved: boolean }).resolved).toBe(false);
  });

  it("prazo remarca, conclui, cancela, reabre e some para outra conta", async () => {
    const created = await owner.json("/api/deadlines", "POST", { caseId, title: "Audiência", kind: "audiencia", dueDate: addDaysYmd(todayYmd(), 8) });
    const id = (created.body["deadline"] as { id: number }).id;
    const moved = await owner.json(`/api/deadlines/${id}`, "PATCH", { dueDate: addDaysYmd(todayYmd(), 15) });
    expect((moved.body["deadline"] as { dueDate: string }).dueDate).toBe(addDaysYmd(todayYmd(), 15));
    expect((await owner.json(`/api/deadlines/${id}`, "PATCH", { dueDate: "2020-01-01" })).body["error"]).toBe("deadline-past");
    expect(((await owner.json(`/api/deadlines/${id}`, "PATCH", { status: "done" })).body["deadline"] as { status: string }).status).toBe("done");
    expect(((await owner.json(`/api/deadlines/${id}`, "PATCH", { status: "canceled" })).body["deadline"] as { status: string }).status).toBe("canceled");
    expect(((await owner.json(`/api/deadlines/${id}`, "PATCH", { status: "open" })).body["deadline"] as { status: string }).status).toBe("open");
    expect((await other.json(`/api/deadlines/${id}`, "PATCH", { status: "done" })).status).toBe(404);
    expect(((await other.call("/api/deadlines")).body["deadlines"] as unknown[]).length).toBe(0);
  });

  it("cancelar cobrança parcial preserva o pago e o recibo; webhook repetido não muda nada", async () => {
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_domain";
    process.env.STRIPE_SECRET_KEY = "sk_test_domain";
    const apiBase = createServer((_r, res) => { res.writeHead(200, { "Content-Type": "application/json" }); res.end(JSON.stringify({ id: "cs_1", url: "https://pay.example/cs_1" })); });
    await new Promise<void>((resolve) => apiBase.listen(8896, "127.0.0.1", resolve));
    process.env.STRIPE_API_BASE = "http://127.0.0.1:8896";
    const checkout = await owner.json("/api/billing/checkout", "POST", { plan: "essencial", provider: "stripe", installments: 3, amountCents: 2000 });
    expect(checkout.body["remainingCents"]).toBe(2900);
    expect((await owner.json("/api/billing/checkout", "POST", { plan: "essencial", provider: "stripe", installments: 1, amountCents: 50 })).body["error"]).toBe("amount-invalid");
    const subId = checkout.body["subscriptionId"] as number;
    const payload = JSON.stringify({ id: "evt_d1", type: "checkout.session.completed",
      data: { object: { id: "cs_1", client_reference_id: String(subId), amount_total: 2000, payment_status: "paid" } } });
    const send = () => {
      const t = Math.floor(Date.now() / 1000);
      const v1 = createHmac("sha256", "whsec_domain").update(`${t}.${payload}`).digest("hex");
      return app.request("/api/webhooks/stripe", { method: "POST", headers: { "stripe-signature": `t=${t},v1=${v1}` }, body: payload });
    };
    expect(((await (await send()).json()) as { duplicate: boolean }).duplicate).toBe(false);
    expect(((await (await send()).json()) as { duplicate: boolean }).duplicate).toBe(true);
    const mid = (await owner.call("/api/billing")).body as { plan: string; subscriptions: { status: string; paidCents: number }[] };
    expect(mid.subscriptions[0]).toMatchObject({ status: "partial", paidCents: 2000 });
    expect(mid.plan).toBe("free");

    expect((await other.json(`/api/billing/subscriptions/${subId}/cancel`, "POST", {})).status).toBe(404);
    const canceled = await owner.json(`/api/billing/subscriptions/${subId}/cancel`, "POST", {});
    expect(canceled.body["subscription"]).toMatchObject({ status: "canceled", paidCents: 2000, remainingCents: 2900 });
    expect((await owner.json(`/api/billing/subscriptions/${subId}/cancel`, "POST", {})).body["error"]).toBe("subscription-not-cancelable");
    const after = (await owner.call("/api/billing")).body as { payments: { id: number; status: string }[] };
    const paid = after.payments.find((p) => p.status === "paid");
    expect(paid).toBeDefined();
    const receipt = await owner.call(`/api/billing/payments/${paid?.id}/receipt`);
    expect(receipt.body["receipt"]).toMatchObject({ paidCents: 2000, remainingCents: 2900, amountCents: 2000 });
    expect((await other.call(`/api/billing/payments/${paid?.id}/receipt`)).status).toBe(404);
    apiBase.close();
    delete process.env.STRIPE_WEBHOOK_SECRET;
    delete process.env.STRIPE_SECRET_KEY;
    delete process.env.STRIPE_API_BASE;
  });

  it("backup JSON reúne clientes, processos, prazos, alertas e cobrança só da conta", async () => {
    const backup = JSON.parse((await owner.call("/api/account/export.json")).text) as Record<string, unknown[]> & { billing: { payments: unknown[] } };
    expect(backup["clients"]).toHaveLength(1);
    expect(backup["cases"]).toHaveLength(1);
    expect(backup["deadlines"]?.length).toBeGreaterThanOrEqual(2);
    expect(backup["alerts"]).toHaveLength(1);
    expect(backup.billing.payments.length).toBeGreaterThan(0);
    const empty = JSON.parse((await other.call("/api/account/export.json")).text) as Record<string, unknown[]>;
    expect(empty["cases"]).toHaveLength(0);
    expect(empty["clients"]).toHaveLength(0);
  });

  it("excluir processo remove prazos e alertas; excluir cliente solta o vínculo", async () => {
    expect((await owner.call(`/api/clients/${clientId}`, { method: "DELETE" })).status).toBe(200);
    const row = ((await owner.call(`/api/cases/${caseId}`)).body["case"]) as { clientId: number | null };
    expect(row.clientId).toBeNull();
    expect((await other.call(`/api/cases/${caseId}`, { method: "DELETE" })).status).toBe(404);
    expect((await owner.call(`/api/cases/${caseId}`, { method: "DELETE" })).status).toBe(200);
    expect(((await owner.call("/api/deadlines")).body["deadlines"] as unknown[]).length).toBe(0);
    expect(((await owner.call("/api/alerts")).body["alerts"] as unknown[]).length).toBe(0);
  });

  it("plano gratuito barra o sexto processo e reativar arquivado respeita o limite", async () => {
    const full = new Session();
    await full.register("cheia@nubima.example.com");
    const uid = one<{ id: number }>("SELECT id FROM users WHERE email = ?", "cheia@nubima.example.com")?.id ?? 0;
    const now = new Date().toISOString();
    for (let i = 0; i < 5; i += 1) {
      run(`INSERT INTO cases (owner_id, numero, numero_formatado, tribunal_alias, tribunal_nome, created_at, updated_at)
           VALUES (?, ?, ?, 'tjsp', 'TJSP', ?, ?)`, uid, `0000000000000000000${i}`, `n${i}`, now, now);
    }
    const blocked = await full.json("/api/cases", "POST", { numero: NUMERO });
    expect(blocked.status).toBe(403);
    expect(blocked.body["error"]).toBe("plan-limit");
    const first = one<{ id: number }>("SELECT id FROM cases WHERE owner_id = ? LIMIT 1", uid)?.id ?? 0;
    expect((await full.json(`/api/cases/${first}`, "PATCH", { archived: true })).status).toBe(200);
    expect((await full.json("/api/cases", "POST", { numero: NUMERO })).status).toBe(201);
    expect((await full.json(`/api/cases/${first}`, "PATCH", { archived: false })).body["error"]).toBe("plan-limit");
  });
});
