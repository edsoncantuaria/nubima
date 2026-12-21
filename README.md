# Nubima

Office docket of cases and deadlines on top of Brazil's DataJud/CNJ public base: lookup by the unified CNJ number, case cover and proceedings, link to the office's own client, deadlines created from new movements, alerts, billing and exports.

![Landing with interactive example](docs/assets/landing-prova-1440.png)
![Docket: tracked cases and case detail](docs/assets/sistema-1440.png)
![Proceedings timeline](docs/assets/andamento-1440.png)
<img src="docs/assets/detalhe-390.png" width="260" alt="Case detail on mobile" />

## What it does

- **Lookup**: CNJ number with check digit (mod 97) and court derived from the J.TR segment, validated before any call. Typed digits are never lost on error. Cover shows class, subjects, judging body, parties, secrecy level and proceedings. Sealed cases show only what the court published.
- **Docket**: tracked cases on the left (client with photo, CNJ, court, last movement, next deadline), detail on the right (compact cover, case deadlines, vertical proceedings timeline). Search plus client/court/label/status filters; archive, restore, stop tracking (with confirmation).
- **Clients**: office clients with photo upload (magic-byte validated), contact, tax ID and notes; each case links to a client and the link shows on the docket, detail, CSV and report.
- **Deadlines**: create (manual, from an alert or from a movement), reschedule, complete, cancel (reversible), reopen, delete. Own calendar; past dates blocked.
- **Alerts**: refreshing one or all cases detects new movements. Alert email goes out by SMTP when configured; without SMTP the alert stays visibly pending, never faked. Alerts can be resolved, reopened or turned into a deadline.
- **Billing**: plans limit tracked cases (blocked with an upgrade path). Mercado Pago or Stripe checkout by environment, 1-12 installments, partial payment, signed and idempotent webhooks, receipts for the paid part with the open balance, cancel an open or partial charge while keeping what was paid and its receipts.
- **Exports**: cases CSV, printable report and full JSON backup (clients, cases, deadlines, alerts, billing).
- **Account**: register/login, HttpOnly cookie (Secure over HTTPS), scrypt, password recovery by SMTP, rate limits, per-owner isolation, office logo.
- pt-BR, English and Spanish (flag selector), neutral copy, no native browser UI (own combobox, calendar, modal, menu, toast, tooltip, file button).

## Limits stated

- DataJud needs a free API key (`DATAJUD_API_KEY`). Without it lookups fail with a visible notice and **no data is invented**.
- Only what the public base returns is shown; secrecy follows the source.
- Email alerts depend on SMTP. Payments depend on provider keys.

## Run it

```bash
npm ci
cp .env.example .env   # DATAJUD_API_KEY, SMTP_*, STRIPE_* / MERCADO_PAGO_*
npm run build
npm start              # http://localhost:8787
```

Development: `npm run dev` (Vite) plus `npm start`.

## Environment

Names only, see `.env.example`: `PORT`, `APP_URL`, `NUBIMA_DB` (`DOZRA_DB` still honored), `DATAJUD_API_KEY`, `DATAJUD_BASE_URL`, `SMTP_HOST/PORT/USER/PASS/FROM`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `MERCADO_PAGO_ACCESS_TOKEN`, `MERCADO_PAGO_WEBHOOK_SECRET`. Webhooks: `/api/webhooks/stripe`, `/api/webhooks/mercadopago`. The DataJud double in `scripts/mock-datajud.mjs` only runs in tests and screenshots, never by default.

Production: HTTPS behind a proxy (cookie gets `Secure`), persistent volume for `data/` (Dockerfile and compose included), keys through the environment only.

## Validation

```bash
npm run check       # tsc + eslint
npm test            # Vitest: core (CNJ mod 97) + API + domain
npm run test:e2e    # Playwright: full journey with created data, axe, 390 px
npm run screenshots # regenerates docs/assets
```

Everything runs on a clean clone with no secrets or network (local DataJud and Stripe doubles).

## Credits

Icons: lucide-react (ISC). Flags: flag-icons (MIT). Fonts embedded from @fontsource-variable: Noto Serif, Noto Sans, Noto Sans Mono (SIL OFL). No stock photo is used. See `docs/decisions.md`. License: MIT.
