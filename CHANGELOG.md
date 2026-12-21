# Changelog

## 2.0.0 — 2026-12-21

- Renamed Dozra → Nubima (repo, UI, emails, receipts, CSV/backup names). Compatibility kept: `DOZRA_DB` env and legacy session cookie name.
- New identity: ink-blue navigation, cool grey-blue work field, dark brass accent, Noto Serif/Sans/Mono, lucide icons; docket master/detail with vertical proceedings timeline; icon-only collapsible sidebar.
- Clients linked to cases (photo upload), deadlines (create/reschedule/complete/cancel/reopen/delete), actionable alerts, cancel pending/partial charges preserving paid receipts, JSON backup.
- Own controls (combobox, calendar, modal, menu, toast, tooltip, segmented); flag language selector.
- New landing with interactive CNJ proof; removed morphicons.
- Tests: 24 unit/API + e2e of the whole journey with axe.

## 1.0.0 — 2026-12-12

- DataJud/CNJ lookup, followed cases, SMTP alerts, office with logo, plans with checkout, signed webhooks, pt/en/es.
