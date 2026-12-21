// Gera favicon, ícones PWA e og.png a partir do ícone Scale do lucide-react (sem desenho próprio).
import { writeFileSync, mkdirSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Scale } from "lucide-react";
import { chromium } from "@playwright/test";

const NAV = "#1c2b3a";
const BRASS = "#e5c158";
const inner = (size, stroke) => renderToStaticMarkup(
  createElement(Scale, { size, color: BRASS, strokeWidth: stroke }),
);

const seloSvg = (px) => {
  const icon = inner(Math.round(px * 0.58), 1.75)
    .replace(/<svg[^>]*>/, `<svg x="${px * 0.21}" y="${px * 0.23}" width="${px * 0.58}" height="${px * 0.58}" viewBox="0 0 24 24" fill="none" stroke="${BRASS}" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">`);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 ${px} ${px}"><rect width="${px}" height="${px}" rx="${px * 0.16}" fill="${NAV}"/><rect width="${px}" height="${px * 0.06}" fill="${BRASS}"/>${icon}</svg>`;
};

mkdirSync("public", { recursive: true });
writeFileSync("public/favicon.svg", seloSvg(64));
writeFileSync("public/manifest.webmanifest", JSON.stringify({
  name: "Nubima", short_name: "Nubima", start_url: "/", display: "standalone",
  background_color: "#e7eaee", theme_color: "#1c2b3a",
  icons: [
    { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
    { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
  ],
}, null, 2));

const font = (name) => `file://${process.cwd()}/node_modules/@fontsource-variable/${name}/files/${name}-latin-wght-normal.woff2`;
const browser = await chromium.launch();
const page = await browser.newPage();
for (const size of [192, 512]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<body style="margin:0">${seloSvg(size)}</body>`);
  await page.screenshot({ path: `public/icon-${size}.png` });
}
await page.setViewportSize({ width: 1200, height: 630 });
await page.setContent(`<style>
@font-face{font-family:S;src:url(${font("noto-serif")});font-weight:100 900}
@font-face{font-family:N;src:url(${font("noto-sans")});font-weight:100 900}
body{margin:0;width:1200px;height:630px;background:#e7eaee;font-family:N;color:#17212b;display:flex;flex-direction:column;justify-content:space-between;padding:72px 80px;box-sizing:border-box;border-left:14px solid ${NAV}}
h1{font:600 76px/1.1 S;margin:0;max-width:880px} p{font-size:28px;color:#465462;margin:0;max-width:760px}
.b{display:flex;align-items:center;gap:20px;font:600 38px S}</style>
<div class="b">${seloSvg(64)}Nubima</div>
<div><h1>Processo acompanhado, prazo na pauta.</h1><p style="margin-top:24px">Consulta no DataJud/CNJ, andamento do processo e alerta de movimentação nova que vira prazo.</p></div>`);
await page.waitForTimeout(400);
await page.screenshot({ path: "public/og.png" });
await browser.close();
