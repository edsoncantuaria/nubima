# Decisions

- React + Vite + TypeScript on the client, Hono on Node, `node:sqlite` for storage: one process, no external database to operate.
- DataJud is the only source of case data. The court index alias is derived from the CNJ J.TR segment; the check digit (mod 97, CNJ Resolution 65/2008) is validated before any request. Without `DATAJUD_API_KEY` lookups fail with a clear error — the app never invents case data. Test doubles exist only in tests/screenshots via `DATAJUD_BASE_URL`.
- `nivelSigilo` is respected by showing exactly what the public base returns, with the level labeled on the cover.
- New-movement detection compares movement keys (code + timestamp + name) on refresh; the alert is emailed via SMTP when configured, otherwise it stays recorded as pending and visible in the app.
- Plans limit followed cases per account. Checkout supports 1–12 installments and partial payment (pay part now, the rest later); the plan activates when the subscription is fully paid via signed webhook.
- Identity: deep leather/rust field (#5C2410) with stitched spine and circular wax seal, warm dense neutral app (#EDE9E4 / #FAF8F5 / #1D1712), rust accent, date-stamp docket sheet. Source Sans 3 is the single type family. Radius 6–8, no decorative pills, tabular numbers, AA contrast, reduced-motion respected.
