# Decisions

- React + Vite + TypeScript on the client, Hono on Node, `node:sqlite` for storage: one process, no external database to operate.
- DataJud is the only source of case data. The court alias comes from the CNJ J.TR segment; the check digit (mod 97, CNJ Resolution 65/2008) is validated before any request. Without `DATAJUD_API_KEY` lookups fail with a clear error and nothing is invented. Doubles exist only in tests/screenshots via `DATAJUD_BASE_URL`, `STRIPE_API_BASE`.
- Secrecy (`nivelSigilo`) is respected by showing exactly what the public base returns.
- New-movement detection compares movement keys on refresh; the alert is emailed via SMTP when configured, otherwise it stays pending and visible, and can be resolved, reopened or turned into a deadline.
- The client (office customer) is a real entity linked to cases (`cases.client_id`, `ON DELETE SET NULL`), not a tag. Deadlines belong to a case and optionally to the alert that originated them; canceling is reversible, deleting asks for confirmation.
- Plans limit tracked (non-archived) cases per account; unarchiving also respects the limit. Checkout supports 1-12 installments and partial payment; the plan activates when the subscription is fully paid by signed webhook. Webhooks are idempotent through `event_key`. Canceling a pending/partial charge keeps `paid_cents` and every paid payment/receipt.
- Backward compatibility: `DOZRA_DB` env and the `dozra_session` cookie (read-only) are still honored after the rename; the session cookie written now is the Nubima one.
- Identity (renewal 2026-12-21): work field cool grey-blue #E7EAEE, sheet #FBFCFD, ink #17212B, navigation-only ink-blue #1C2B3A sidebar, dark brass #8A6508 as the single accent (white text 5.3:1), semantic green/amber/red/blue always with icon or label. Noto Serif (titles, case number) + Noto Sans (UI) + Noto Sans Mono (tabular CNJ, dates, money), weight up to 600, radius up to 6, no decorative shadow. PT Serif/PT Sans/PT Mono were dropped because @fontsource only ships 400/700 for them. Fingerprint in `projeto.json`.
- Navigation: collapsible icon-only sidebar (custom tooltip, state persisted in localStorage) because master/detail needs width; bottom bar on phones. No counters in menu items.
- Landing: single protagonist is a real interactive proof (CNJ mod-97 validation live, cover, track, new movement settling on the timeline, alert, deadline reschedule/complete). No stock photo and no hand-drawn illustration; icons are lucide only.
- Icons: lucide-react only. `morphicons` and the hand-built seal/spine artwork were removed; the favicon/PWA icons/OG image are generated from the lucide `Scale` icon by `scripts/brand.mjs`.
- Controls are custom (combobox, segmented, date picker, menu, modal, toast, tooltip, file button); no native select/radio/checkbox/date/details/title, no alert/confirm/prompt.

## Reference check (clean code / structure)

| Reference | What was mirrored | Where | Divergence |
| --- | --- | --- | --- |
| honojs/hono app composition | one `Hono` app with `register*` modules by resource, each taking shared deps | `server/app.ts`, `server/{auth,clients,cases,deadlines,billing}.ts` | deps are passed as an object instead of Hono context variables |
| nestjs/typescript-starter | module per resource, thin controller, pure helpers shared | `server/*.ts`, `shared/core.ts` | no DI container; plain functions |
