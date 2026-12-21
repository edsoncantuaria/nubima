# Nubima

Pauta de processos e prazos do escritório sobre a base pública DataJud/CNJ: consulta pelo número único, capa e andamento, vínculo com o cliente do escritório, prazos criados a partir de movimentação nova, alertas, cobrança e exportações.

![Landing com exemplo interativo](docs/assets/landing-prova-1440.png)
![Pauta: processos acompanhados e detalhe](docs/assets/sistema-1440.png)
![Linha do tempo do andamento](docs/assets/andamento-1440.png)
<img src="docs/assets/detalhe-390.png" width="260" alt="Detalhe do processo no celular" />

## O que faz

- **Consulta**: número CNJ com dígito verificador (mod 97) e tribunal derivado do segmento J.TR, validados antes de qualquer chamada. O digitado nunca se perde em erro. A capa mostra classe, assuntos, órgão julgador, partes, sigilo e andamento. Processo sigiloso mostra só o que o tribunal publicou.
- **Pauta**: processos à esquerda (cliente com foto, CNJ, tribunal, última movimentação, próximo prazo), detalhe à direita (capa enxuta, prazos do processo, linha do tempo vertical). Busca e filtros por cliente, tribunal, etiqueta e situação; arquivar, reativar, remover acompanhamento (com confirmação).
- **Clientes**: cadastro com foto (validada por magic bytes), contato, CPF/CNPJ e observações; cada processo se vincula a um cliente, visível na pauta, no detalhe, no CSV e no relatório.
- **Prazos**: criar (manual, de um alerta ou de uma movimentação), remarcar, concluir, cancelar (reversível), reabrir, excluir. Calendário próprio; data passada bloqueada.
- **Alertas**: atualizar um ou todos detecta movimentação nova. O e-mail sai por SMTP quando configurado; sem SMTP o alerta fica pendente e visível, nunca fingido. Alerta pode ser resolvido, reaberto ou virar prazo.
- **Cobrança**: planos limitam processos acompanhados (bloqueio com caminho de upgrade). Checkout Mercado Pago ou Stripe por ambiente, 1-12 parcelas, pagamento parcial, webhooks assinados e idempotentes, recibo da parte paga com o restante em aberto, cancelamento de cobrança pendente ou parcial preservando o pago e os recibos.
- **Exportações**: CSV de processos, relatório imprimível e backup JSON completo (clientes, processos, prazos, alertas, cobrança).
- **Conta**: cadastro/login, cookie HttpOnly (Secure em HTTPS), scrypt, recuperação por SMTP, limite de tentativas, isolamento por dono, logo do escritório.
- pt-BR, inglês e espanhol (seletor por bandeira), copy neutra, sem UI nativa do navegador (combobox, calendário, modal, menu, toast, tooltip e botão de arquivo próprios).

## Limites declarados

- O DataJud exige chave gratuita (`DATAJUD_API_KEY`). Sem ela a consulta falha com aviso visível e **nenhum dado é inventado**.
- Só aparece o que a base pública devolve; o sigilo segue a fonte.
- Alerta por e-mail depende de SMTP. Pagamento depende das chaves do provedor.

## Rodar

```bash
npm ci
cp .env.example .env   # DATAJUD_API_KEY, SMTP_*, STRIPE_* / MERCADO_PAGO_*
npm run build
npm start              # http://localhost:8787
```

Desenvolvimento: `npm run dev` (Vite) mais `npm start`.

## Ambiente

Só os nomes, veja `.env.example`: `PORT`, `APP_URL`, `NUBIMA_DB` (`DOZRA_DB` ainda é aceita), `DATAJUD_API_KEY`, `DATAJUD_BASE_URL`, `SMTP_HOST/PORT/USER/PASS/FROM`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `MERCADO_PAGO_ACCESS_TOKEN`, `MERCADO_PAGO_WEBHOOK_SECRET`. Webhooks: `/api/webhooks/stripe`, `/api/webhooks/mercadopago`. O duplo do DataJud em `scripts/mock-datajud.mjs` só roda em testes e capturas, nunca por padrão.

Produção: HTTPS atrás de proxy (o cookie recebe `Secure`), volume persistente para `data/` (Dockerfile e compose incluídos), chaves só por ambiente.

## Validação

```bash
npm run check       # tsc + eslint
npm test            # Vitest: núcleo (CNJ mod 97) + API + domínio
npm run test:e2e    # Playwright: jornada completa com dados criados, axe, 390 px
npm run screenshots # regenera docs/assets
```

Tudo roda em clone limpo, sem segredos nem rede (duplos locais de DataJud e Stripe).

## Créditos

Ícones: lucide-react (ISC). Bandeiras: flag-icons (MIT). Fontes embutidas de @fontsource-variable: Noto Serif, Noto Sans, Noto Sans Mono (SIL OFL). Nenhuma foto de banco de imagens é usada. Veja `docs/decisions.md`. Licença: MIT.
