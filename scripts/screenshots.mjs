import { chromium } from "@playwright/test";
import { spawn } from "node:child_process";
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const PORT = 8894;
const MOCK_PORT = 8898;
const base = `http://127.0.0.1:${PORT}`;
const dbFile = "/tmp/dozra-screenshots.db";
rmSync(dbFile, { force: true });
mkdirSync("capturas", { recursive: true });
mkdirSync("docs/assets", { recursive: true });

const server = spawn("node", ["scripts/e2e-server.mjs"], {
  env: { ...process.env, PORT: String(PORT), MOCK_DATAJUD_PORT: String(MOCK_PORT), DOZRA_DB: dbFile },
  stdio: "ignore",
});

async function waitHealth() {
  for (let i = 0; i < 60; i += 1) {
    try {
      const r = await fetch(`${base}/api/health`);
      if (r.ok) return;
    } catch { /* retry */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("server did not start");
}

function makeLogo() {
  const size = 160;
  const rows = [];
  for (let y = 0; y < size; y += 1) {
    const row = Buffer.alloc(1 + size * 4);
    for (let x = 0; x < size; x += 1) {
      const spine = x < 34;
      const dx = x - 96; const dy = y - 80;
      const seal = dx * dx + dy * dy < 34 * 34;
      const ring = dx * dx + dy * dy < 42 * 42;
      const [r, g, b] = seal ? [140, 47, 14] : ring ? [227, 205, 178]
        : spine ? [62, 23, 10] : [92, 36, 16];
      row.set([r, g, b, 255], 1 + x * 4);
    }
    rows.push(row);
  }
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type), data]);
    let crc = 0xffffffff;
    for (const byte of body) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
    const crcBuf = Buffer.alloc(4); crcBuf.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
    return Buffer.concat([len, body, crcBuf]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr), chunk("IDAT", deflateSync(Buffer.concat(rows))), chunk("IEND", Buffer.alloc(0)),
  ]);
}

try {
  await waitHealth();
  const browser = await chromium.launch();
  const widths = [390, 768, 1366, 1440];

  for (const width of widths) {
    const page = await browser.newPage({ viewport: { width, height: width < 800 ? 844 : 900 } });
    await page.goto(base);
    await page.waitForTimeout(700);
    await page.screenshot({ path: `capturas/landing-${width}.png` });
    await page.close();
  }

  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(base);
  await page.getByRole("button", { name: "Consultar meu primeiro processo" }).click();
  await page.getByLabel("Meu nome").fill("Advogada Exemplo");
  await page.getByLabel("Meu e-mail").fill("capturas@dozra.example.com");
  await page.getByLabel("Minha senha").fill("senha-forte-123");
  await page.getByRole("button", { name: "Criar minha conta" }).click();
  await page.getByLabel("Nome do meu escritório").fill("Duarte Advocacia Exemplo");
  await page.getByLabel("Meu CNPJ ou CPF").fill("11222333000181");
  writeFileSync("/tmp/dozra-logo.png", makeLogo());
  await page.locator('input[type="file"]').first().setInputFiles("/tmp/dozra-logo.png");
  await page.getByRole("button", { name: "Criar meu escritório" }).click();

  await page.getByRole("button", { name: "Consultar", exact: true }).first().click();
  await page.getByLabel("Número do processo (CNJ)").fill("10023457320248260100");
  await page.getByRole("button", { name: "Consultar a capa" }).click();
  await page.getByText("Marina Duarte Exemplo").waitFor();
  await page.getByRole("button", { name: "Guardar na minha estante" }).click();
  await page.getByRole("button", { name: "Atualizar esta capa" }).waitFor();
  await page.getByRole("button", { name: "Atualizar esta capa" }).click();
  await page.getByText("Juntada de petição de manifestação").waitFor();
  await page.waitForTimeout(5600);
  await page.screenshot({ path: "capturas/capa-1440.png" });

  await page.getByRole("button", { name: "Consultar", exact: true }).first().click();
  await page.getByLabel("Número do processo (CNJ)").fill("50012343720234036100");
  await page.getByRole("button", { name: "Consultar a capa" }).click();
  await page.getByText("Ministério Público Federal").waitFor();
  await page.getByRole("button", { name: "Guardar na minha estante" }).click();
  await page.getByRole("button", { name: "Voltar para minha estante" }).click();
  await page.getByText("Alertas aguardando envio").waitFor();
  await page.waitForTimeout(5600);
  await page.screenshot({ path: "capturas/estante-1440.png" });

  for (const width of widths) {
    await page.setViewportSize({ width, height: width < 800 ? 844 : 900 });
    await page.waitForTimeout(400);
    await page.screenshot({ path: `capturas/estante-${width}.png` });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator(".shelf-row").first().click();
  await page.getByRole("button", { name: "Atualizar esta capa" }).waitFor();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(5600);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: "capturas/capa-390.png" });

  await browser.close();
  copyFileSync("capturas/landing-1440.png", "docs/assets/landing-1440.png");
  copyFileSync("capturas/capa-1440.png", "docs/assets/capa-1440.png");
  copyFileSync("capturas/estante-1440.png", "docs/assets/estante-1440.png");
  copyFileSync("capturas/capa-390.png", "docs/assets/capa-390.png");
  process.stdout.write("screenshots done\n");
} finally {
  server.kill();
}
