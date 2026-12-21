// Gera as capturas de docs/assets (e capturas-depois/) contra o servidor local com o duplo do DataJud.
import { chromium } from "@playwright/test";
import { spawn } from "node:child_process";
import { createHmac } from "node:crypto";
import { mkdirSync, rmSync } from "node:fs";
import { deflateSync } from "node:zlib";

const PORT = 8894;
const base = `http://127.0.0.1:${PORT}`;
const dbFile = "/tmp/nubima-screenshots.db";
const outDirs = ["capturas-depois", "docs/assets"];
rmSync(dbFile, { force: true });
outDirs.forEach((d) => mkdirSync(d, { recursive: true }));

const server = spawn("node", ["scripts/e2e-server.mjs"], {
  env: { ...process.env, PORT: String(PORT), MOCK_DATAJUD_PORT: "8898", NUBIMA_DB: dbFile },
  stdio: "ignore",
});

async function waitHealth() {
  for (let i = 0; i < 60; i += 1) {
    try { if ((await fetch(`${base}/api/health`)).ok) return; } catch { /* retry */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("server did not start");
}

function png(w, h, rgb) {
  const crc = (buf) => { let c; const t = []; for (let n = 0; n < 256; n += 1) { c = n; for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    let r = 0xffffffff; for (const b of buf) r = t[(r ^ b) & 0xff] ^ (r >>> 8); return (r ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const rows = [];
  for (let y = 0; y < h; y += 1) { const row = Buffer.alloc(1 + w * 3); for (let x = 0; x < w; x += 1) {
    const shade = 1 - (y / h) * 0.25; row.set(rgb.map((v) => Math.round(v * shade)), 1 + x * 3); } rows.push(row); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(Buffer.concat(rows))), chunk("IEND", Buffer.alloc(0))]);
}

const ymd = (d) => d.toISOString().slice(0, 10);
const plus = (n) => ymd(new Date(Date.now() + n * 86_400_000));

await waitHealth();
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "pt-BR" });
const page = await ctx.newPage();
const shot = async (name, opts = {}) => {
  await page.waitForTimeout(450);
  for (const dir of outDirs) await page.screenshot({ path: `${dir}/${name}.png`, ...opts });
};
const api = (path, data) => page.request.post(`${base}${path}`, { data });

try {
  // landing e login sem sessão
  await page.goto(base);
  await page.waitForTimeout(500);
  await shot("landing-inicial-1440");
  await page.getByRole("button", { name: "Consultar processo" }).click();
  await page.getByRole("button", { name: "Acompanhar processo" }).click();
  await page.getByRole("button", { name: "Simular movimentação nova" }).click();
  await page.getByRole("button", { name: "Criar prazo" }).click();
  await shot("landing-prova-1440");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await shot("landing-390", { fullPage: false });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.reload();
  await page.getByRole("button", { name: "Entrar" }).click();
  await shot("login-1440");

  // dados criados pela API (mesmas rotas da interface)
  await api("/api/auth/register", { name: "Paula Exemplo", email: "capturas@nubima.example.com", password: "senha-forte-123" });
  const form = new FormData();
  form.set("name", "Duarte & Exemplo Advocacia"); form.set("document", "11.222.333/0001-81");
  form.set("logo", new Blob([png(160, 160, [28, 43, 58])], { type: "image/png" }), "logo.png");
  await page.request.post(`${base}/api/companies`, { multipart: { name: "Duarte & Exemplo Advocacia", document: "11.222.333/0001-81",
    logo: { name: "logo.png", mimeType: "image/png", buffer: png(160, 160, [28, 43, 58]) } } });
  const mk = async (name, contact, color) => (await (await page.request.post(`${base}/api/clients`, { multipart: {
    name, contact, document: "", notes: "",
    ...(color ? { photo: { name: "f.png", mimeType: "image/png", buffer: png(120, 120, color) } } : {}) } })).json()).client;
  const marina = await mk("Marina Duarte Exemplo", "marina@exemplo.test", [132, 148, 164]);
  const horizonte = await mk("Paulo Andrade Exemplo", "(21) 90000-0000", null);
  await api("/api/cases/search", { numero: "10023457320248260100" });
  const c1 = (await (await api("/api/cases", { numero: "10023457320248260100", clientId: marina.id })).json()).case;
  await api("/api/cases", { numero: "50012343720234036100", clientId: horizonte.id });
  await page.request.post(`${base}/api/cases/${c1.id}/refresh`, { data: {} });
  const alerts = (await (await page.request.get(`${base}/api/alerts`)).json()).alerts;
  await api("/api/deadlines", { caseId: c1.id, title: "Manifestar sobre a petição de manifestação", dueDate: plus(3), kind: "prazo", notes: "", alertId: alerts[0]?.id });
  await api("/api/deadlines", { caseId: c1.id, title: "Audiência de conciliação", dueDate: plus(14), kind: "audiencia", notes: "" });
  await api("/api/billing/checkout", { plan: "essencial", provider: "stripe", installments: 3, amountCents: 2000 });
  const billing = await (await page.request.get(`${base}/api/billing`)).json();
  const sub = billing.subscriptions[0].id;
  const payload = JSON.stringify({ id: "evt_cap_1", type: "checkout.session.completed",
    data: { object: { id: "cs_cap_1", client_reference_id: String(sub), amount_total: 2000, payment_status: "paid" } } });
  const ts = Math.floor(Date.now() / 1000);
  await page.request.post(`${base}/api/webhooks/stripe`, { data: payload,
    headers: { "stripe-signature": `t=${ts},v1=${createHmac("sha256", "whsec_e2e").update(`${ts}.${payload}`).digest("hex")}` } });

  await page.goto(base);
  await page.waitForSelector(".case-item");
  await shot("sistema-1440");
  await page.getByRole("button", { name: "Alertas de movimentação" }).click();
  await shot("alertas-1440");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Consultar processo" }).click();
  await page.getByLabel("Número do processo (CNJ)").fill("50012343720234036100");
  await shot("consulta-1440");
  await page.keyboard.press("Escape");
  await page.locator(".detail-section").nth(1).scrollIntoViewIfNeeded();
  await page.locator(".detail").screenshot({ path: "capturas-depois/andamento-1440.png" });
  await page.locator(".detail").screenshot({ path: "docs/assets/andamento-1440.png" });
  for (const [label, name] of [["Clientes", "clientes"], ["Prazos", "prazos"], ["Cobrança", "cobranca"], ["Escritório", "escritorio"]]) {
    await page.getByRole("button", { name: label }).first().click();
    await shot(`${name}-1440`);
  }
  await page.getByRole("button", { name: "Cobrança" }).first().click();
  await page.getByRole("button", { name: "Recibo" }).first().click();
  await shot("recibo-1440");
  await page.keyboard.press("Escape");

  // celular
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await page.locator(".bottom-nav").getByRole("button", { name: "Pauta" }).click();
  await page.waitForTimeout(400);
  await shot("sistema-390");
  await page.locator(".case-item").first().click();
  await shot("detalhe-390");
  for (const [label, name] of [["Clientes", "clientes"], ["Prazos", "prazos"], ["Cobrança", "cobranca"]]) {
    await page.locator(".bottom-nav").getByRole("button", { name: label }).click();
    await shot(`${name}-390`);
  }
} finally {
  await browser.close();
  server.kill("SIGTERM");
}
