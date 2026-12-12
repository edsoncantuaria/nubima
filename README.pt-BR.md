# Dozra

Consulta processual na base pública DataJud/CNJ: digito o número único CNJ, vejo a capa dos autos (classe, assunto, órgão julgador, partes) e a folha de andamento com carimbo de data, guardo o processo na minha estante e recebo e-mail quando aparece movimentação nova.

![Landing do Dozra](docs/assets/landing-1440.png)
![Capa do processo](docs/assets/capa-1440.png)
![Estante de autos](docs/assets/estante-1440.png)
<img src="docs/assets/capa-390.png" width="300" alt="Capa no celular" />

## O que ele faz

- Consulta real ao DataJud pelo número CNJ: dígito verificador (módulo 97) conferido, tribunal derivado do segmento J.TR (TJ*, TRF1–6, TRT1–24, TST, STJ, STF, TSE/TRE, STM/TJM), `POST api_publica_<alias>/_search` com `Authorization: APIKey`. Sem `DATAJUD_API_KEY`, o app avisa com clareza e não mostra dado inventado. Processo em sigilo (`nivelSigilo`) mostra só o que o tribunal publicou.
- Estante de processos acompanhados: tabela densa, busca, etiquetas próprias, notas internas, arquivar/remover (modal próprio), atualizar um ou todos, detecção de movimentação nova, alerta por e-mail via SMTP (sem SMTP o alerta fica visivelmente pendente — nada fingido), exportação CSV e relatório imprimível.
- Conta e escritório: cadastro/login/logout, sessão em cookie HttpOnly, senha com scrypt, recuperação por e-mail SMTP (token nunca aparece na tela nem em log), rate limit, autorização por dono, logo do escritório com validação por magic bytes, prévia/troca/remoção.
- Cobrança: planos com limite de processos, checkout Mercado Pago ou Stripe por ambiente, 1–12x, pagamento parcial (pago uma parte agora e o resto depois), webhooks com assinatura verificada, histórico/recibos. Sem provedor configurado, o checkout falha com erro claro.
- Interface em pt-BR, inglês e espanhol, primeira pessoa onde o usuário fala. Zero UI nativa: seletor, modal, toast, botão de arquivo e popover ⓘ próprios.

## Stack

React + Vite + TypeScript, Hono em Node, SQLite via `node:sqlite`. Um processo serve API e frontend buildado.

## Como rodar

```bash
npm ci
cp .env.example .env   # preencha DATAJUD_API_KEY (grátis em datajud-wiki.cnj.jus.br), SMTP e pagamento
npm run build
npm start              # http://localhost:8787
```

Desenvolvimento: `npm run dev` (Vite na 5173, proxy de `/api` para 8787) e `npm start` em outro terminal.

## Configuração

Veja `.env.example` — só nomes. `DATAJUD_API_KEY` é obrigatória para consultar; `DATAJUD_BASE_URL` troca o host da API. `SMTP_*` liga recuperação e alerta por e-mail. `STRIPE_*` / `MERCADO_PAGO_*` ligam checkout e webhooks (`/api/webhooks/stripe`, `/api/webhooks/mercadopago`). `APP_URL` é a URL pública usada em e-mails e retornos de pagamento.

## Testes

```bash
npm run check       # typecheck + lint
npm test            # Vitest unitário + API (dublê local do DataJud)
npm run test:e2e    # Playwright fluxo completo, larguras 390/768/1366/1440
npm run screenshots # regenera capturas/ e docs/assets
```

Tudo roda de clone limpo, sem segredo e sem rede externa: os testes usam um dublê local do DataJud (`scripts/mock-datajud.mjs`).

## Deploy

Qualquer host Node 24: `npm ci && npm run build && npm start` atrás de HTTPS, com o ambiente acima e volume persistente para `data/`. `Dockerfile` e `docker-compose.yml` inclusos.

Licença: MIT. Decisões em `docs/decisions.md`.
