# Dozra

Case lookup on Brazil's DataJud/CNJ public base: I type the unified CNJ number, see the case cover (class, subject, judging body, parties) and the docket sheet with date stamps, keep the file on my shelf, and get an email when a new movement appears.

![Dozra landing](docs/assets/landing-1440.png)
![Case cover](docs/assets/capa-1440.png)
![Shelf of case files](docs/assets/estante-1440.png)
<img src="docs/assets/capa-390.png" width="300" alt="Case cover on mobile" />

## What it does

- Real DataJud lookup by CNJ number: check digit (mod 97) validated, court derived from the J.TR segment (TJ*, TRF1–6, TRT1–24, TST, STJ, STF, TSE/TRE, STM/TJM), `POST api_publica_<alias>/_search` with `Authorization: APIKey`. Without `DATAJUD_API_KEY` the app says so clearly and shows no invented data. Sealed cases (`nivelSigilo`) show only what the court published.
- Shelf of followed cases: dense table, search, own tags, internal notes, archive/remove (own modal), refresh one or all, new-movement detection, email alert via SMTP (without SMTP the alert stays visibly pending — never faked), CSV export and printable report.
- Account and office: register/login/logout, HttpOnly session cookie, scrypt password hashing, password recovery by SMTP email (no token ever shown on screen or log), rate limits, per-owner authorization, office logo upload with magic-byte validation, preview/change/remove.
- Billing: plans with case limits, Mercado Pago or Stripe checkout by environment, 1–12 installments, partial payment (pay part now, the rest later), signature-verified webhooks, payment history/receipts. Without a provider configured, checkout fails clearly.
- Interface in pt-BR, English and Spanish, first person where the user speaks. No native browser UI: own picker, modal, toast, file button and info popover.

## Stack

React + Vite + TypeScript, Hono on Node, SQLite via `node:sqlite`. One process serves API and built frontend.

## Run it

```bash
npm ci
cp .env.example .env   # fill DATAJUD_API_KEY (free at datajud-wiki.cnj.jus.br), SMTP and payment keys
npm run build
npm start              # http://localhost:8787
```

Development: `npm run dev` (Vite on 5173, proxying `/api` to 8787) plus `npm start` in another terminal.

## Configuration

See `.env.example` — names only. `DATAJUD_API_KEY` is required for lookups; `DATAJUD_BASE_URL` overrides the API host. `SMTP_*` enables recovery and movement-alert email. `STRIPE_*` / `MERCADO_PAGO_*` enable checkout and webhooks (`/api/webhooks/stripe`, `/api/webhooks/mercadopago`). `APP_URL` is the public base URL used in emails and payment returns.

## Tests

```bash
npm run check       # typecheck + lint
npm test            # Vitest unit + API (local DataJud double)
npm run test:e2e    # Playwright full flow, widths 390/768/1366/1440
npm run screenshots # regenerates capturas/ and docs/assets
```

Everything runs from a clean clone with no secrets and no external network: tests use a local DataJud double (`scripts/mock-datajud.mjs`).

## Deploy

Any Node 24 host: `npm ci && npm run build && npm start` behind HTTPS, with the environment above and a persistent volume for `data/`. A `Dockerfile` and `docker-compose.yml` are included.

License: MIT. See `docs/decisions.md` for the design and architecture decisions.
