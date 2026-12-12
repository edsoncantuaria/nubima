# Contributing

1. Fork and branch from `main`.
2. `npm ci`, then keep `npm run check`, `npm test` and `npm run test:e2e` green.
3. No secrets in the repo: configuration is by environment (`.env.example` lists names only).
4. UI text goes through `src/i18n.ts` / `src/i18n-more.ts` in pt-BR, English and Spanish.
5. Regenerate screenshots (`npm run screenshots`) when the visual changes.
