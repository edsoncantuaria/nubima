# Nubima (ex-Dozra) — notas da renovação 29/42 (21/12/2026)

Branch `renovacao` (base `7cf728b`). O nome do arquivo segue o combinado (`DOZRA-NOTAS.md`); o conteúdo é do Nubima.

## 1. Diagnóstico (o que estava errado)

Confirmado nos prints de `capturas-antes/` (não versionados): campo couro/ferrugem saturado dominante, papel creme, capa com lombada costurada e lacre circular girando, Source Sans 3 (mesma do vizinho Mervan) e morphicons no chevron: metáfora mandando na tela, fora da régua sóbria. Dores de domínio confirmadas no código: sem cliente vinculado ao processo (só tag/nota), sem prazo/tarefa, sem cancelar cobrança pendente/parcial, alerta sem ação (marcar/resolver), sem backup da conta, sem edição de cliente/nota/prazo.

## 2. Nome

- **Dozra reprovado, Nubima aprovado**: validação com o agy feita pelo coordenador antes desta etapa (relato recebido: Dozra com `-zr-`, colisão de som com Dofri/`-vra`, homônimo farmacêutico, `dozra.com` já registrado; Lorpel reprovado; Nubima 5/5). **Não reexecutei o agy** (cota), então esse parecer é de segunda mão.
- RDAP reexecutado por mim em 21/12/2026: `nubima.com.br` → 404 (registro.br) e `nubima.com` → 404 (Verisign): aparentemente livres. **Domínio não registrado; INPI não verificado.**
- Repo já renomeado (`edsoncantuaria/nubima`, remote atualizado). Resíduo visível "Dozra": zerado em UI, landing, e-mails (alerta/recuperação), recibo, relatório, CSV (`nubima-processos.csv`), backup (`nubima-backup.json`), READMEs, meta/og/manifest, package, capturas, testes, logo. Identificadores internos mantidos de propósito: `DOZRA_DB` (env aceita como fallback de `NUBIMA_DB`) e o cookie `dozra_session` (só lido, para não derrubar sessões existentes; o cookie gravado é o do Nubima), e `ex_nome: "Dozra"` no `projeto.json` (histórico).

## 3. Pesquisa da categoria (o que foi realmente lido, 21/12/2026)

| Produto | Faz bem | Padrões | Aproveitar |
| --- | --- | --- | --- |
| Escavador | consulta por CPF/CNPJ/nome/número; acompanhamento com notificação | CTA gratuito, resumo em linguagem simples | explicar a movimentação de forma curta; notificação |
| Projuris (ADV/Oystr) | monitora tribunais e classifica movimentações | atalhos de pergunta ("prazos críticos desta semana"), resposta com link ao registro | link direto do alerta ao processo (feito: "Abrir processo") |
| Astrea (Aurum) | prazos, audiências, tarefas, clientes, financeiro; publicação vira atividade | kanban, etiquetas, app móvel | alerta virando prazo na agenda (feito); etiquetas (já havia) |
| Jusbrasil, DataJud (wiki), Legal One | **inacessíveis**: Jusbrasil e wiki do DataJud responderam 403; a home da Thomson Reuters não cita o Legal One | — | sem informação, nada inventado |

Preços citados na página do Astrea (Smart, 500 processos, R$ 379/439) não foram usados para mexer em plano/preço.

### Referências de design (fonte a fonte; leitura só do texto das páginas, sem ver animação)

| Fonte | Lido | Padrão extraído | Encaixe |
| --- | --- | --- | --- |
| styles.refero.design | sim (200) | biblioteca de estilos por DESIGN.md, cards com screenshot | só contexto; nada copiado |
| reactbits.dev | sim | categorias Micro Interactions/Animations, componentes em código-fonte; item "Pro" existe | nenhum código usado; padrão reescrito: nada |
| scrolltide.co | sim | hero/CTA com scroll; quase tudo "Premium" ($29/mês) | nada pago usado |
| landingfolio.com | em parte (resumo do modelo após ~40 mil caracteres) | seções por tipo (hero, CTA, header) | estrutura hero + seções por função |
| navbar.gallery | sim, só a home | categoria "Side Bar" (52 entradas) existe; **não abri**, padrão não confirmado | sidebar colapsável é decisão do enunciado, não confirmada pela fonte |
| cta.gallery | sim, só a home | sem textos de CTA legíveis | CTA verbo+objeto vem do enunciado |
| 60fps.design | sim, só a home | filtros Tooltip/Stagger/Fade (animações iOS) | só como direção: marco que assenta com `transform`/`opacity`; não confirmei propriedades |
| designspells.com | home aberta (200, sem 429); só títulos | entradas de animação/interação | sem detalhe verificado |
| transitions.dev (só free) | sim, truncada | trocar `transition: all` por `opacity`/`transform` com tokens e `prefers-reduced-motion: reduce` → `transition: none` | adotado como princípio: tokens `--t-fast/--t-mid/--ease`, reduced-motion global; nada Pro, nada reempacotado |
| detail.design | sim | índice de detalhes (hold-to-reveal) | sem especificação |
| interfaces.dev | só índice | "4 principles of transition" (não lido) | sem especificação |
| animos.design / animos.dev / motionin.dev / motion.in | **DNS falhou** (ENOTFOUND/EAI_AGAIN) | — | parcial honesto |
| Morphin, Desengs, Viewport UI, Native Cook | não pesquisados (sem URL conhecida/orçamento) | — | parcial honesto |

Resultado honesto: as referências deram direção geral (princípios de transição, sidebar, CTA), não especificação; durações/easing vêm de tokens próprios (140 ms feedback, 320 ms transições).

## 4. Identidade, ícone, fontes, cor, navegação

- **Fingerprint** em `projeto.json` (6 dimensões) conferido contra `_padrao/fingerprints.md` (lido). Vizinho mais próximo: **Exvia** (cinza-azulado frio #E7EBEF, sidebar colapsável com tooltip). Diferenças: layout (mestre-detalhe 2 painéis com linha do tempo vs. bandeja 3 painéis), tipografia (Noto Serif/Sans/Mono vs. Schibsted/Fragment Mono), cor/campo (sidebar escura azul-tinta + latão vs. trilho claro + ciano-aço), forma (marcos quadrados no fio vs. régua de confiança), movimento (marco assenta vs. varredura). Navegação igual em estrutura (sidebar colapsável) → **5/6** de diferença, acima de 4. Linha **não** foi adicionada a `_padrao/fingerprints.md` (fora do escopo "só dozra"): texto pronto abaixo.
- Campo #E7EAEE, folha #FBFCFD, tinta #17212B, sidebar #1C2B3A só na navegação, latão #8A6508 (branco 5,3:1) em ação primária/foco/prazo do dia; verde/âmbar/vermelho/azul sempre com ícone ou rótulo. Raio máx. 6, peso máx. 600, sem sombra decorativa.
- **Fontes**: PT Serif/Sans/Mono descartadas (@fontsource só tem 400/700); usadas **Noto Serif Variable** (títulos, CNJ), **Noto Sans Variable** (interface), **Noto Sans Mono Variable** (CNJ, datas, valores tabulares), embutidas por @fontsource-variable, sem CDN.
- **Ícone**: `Scale` do lucide-react (conferido: não consta nos vizinhos de `fingerprints.md`), em selo azul-tinta com filete latão; favicon, ícones PWA 192/512, manifest e `og.png` gerados por `scripts/brand.mjs` a partir do ícone do pacote (nenhum SVG desenhado à mão). Morphicons e lacre/lombada removidos.
- **Navegação**: sidebar colapsável para coluna só-ícones (64 px, tooltip próprio, `aria-label`, estado em localStorage; capturada em `capturas-depois/sidebar-recolhida-1440.png`), lista de processos também recolhível (≥960 px), barra inferior de 5 destinos no celular. Destinos: Pauta, Clientes, Prazos, Cobrança, Escritório (alertas são exceção acionável na Pauta, não destino). Sem contadores em menu.
- **Foto**: nenhuma. Protagonista da landing = prova interativa real (CNJ mod 97 ao vivo → capa → acompanhar → movimentação assenta na linha do tempo → alerta pendente (SMTP) → prazo remarcar/concluir; dados rotulados fictícios). Sem foto, sem ilustração; logo `Scale` do lucide. Fonte/licença de foto: não se aplica.
- **Linha para `fingerprints.md`** (aplicar pelo coordenador): `| Nubima | mestre-detalhe: lista de processos recolhível + detalhe com capa enxuta, prazos e linha do tempo vertical; landing com prova interativa | Noto Serif/Sans/Mono Variable (até 600) | cinza-azulado #E7EAEE, sidebar azul-tinta #1C2B3A, latão #8A6508 | folha reta com filete latão, marcos quadrados no fio, raio ≤6 | sidebar escura colapsável em ícones com tooltip; barra inferior no celular | marco de andamento assenta na linha do tempo (transform/opacity), reduced-motion estático |`

## 5. Controles próprios

Combobox (busca opcional), segmentado (plano/provedor/situação), calendário próprio, menu …, modal/gaveta (foco preso, Esc, `alertdialog` nas confirmações), toast com ação, tooltip, botão de arquivo (input oculto) com prévia, avatar. Não implementados por não terem uso: checkbox, radio nativo, switch. Grep conferido em `src/` e `index.html`: sem `<details>`, `<summary>`, `title=` de elemento, `alert(`/`confirm(`/`prompt(`, `<select>`, `type=radio|checkbox|date|number`; os acertos restantes são props de componentes próprios (`title`, `confirm`, `alert`).

## 6. Matriz de funcionalidades × cobertura

| Capacidade | Onde | Cobertura |
| --- | --- | --- |
| CNJ mod 97 + tribunal derivado, erro sem perder o digitado | `shared/core.ts`, ConsultModal, Proof | unit + e2e (landing e modal) |
| Consulta DataJud (env), falha visível sem chave | `server/datajud.ts`, aviso no modal | api.test (503 sem provedor) + aviso no e2e |
| Cliente com foto (magic byte), editar, remover | `server/clients.ts`, ClientDrawer | domain.test + e2e |
| Vínculo cliente↔processo (lista, detalhe, CSV, backup) | `cases.client_id` | domain.test + e2e |
| Atualizar um/todos, movimentação nova, alerta pendente sem SMTP | `server/cases.ts` | api/domain.test + e2e |
| Alerta: resolver, reabrir, virar prazo | AlertsDrawer | domain.test + e2e |
| Prazo: criar (manual/alerta/movimentação), remarcar, concluir, cancelar, reabrir, excluir, data passada bloqueada | `server/deadlines.ts`, DeadlineParts | domain.test + e2e |
| Arquivar/reativar (respeita limite), remover com confirmação | CaseDetail | domain.test (limite) + e2e parcial |
| Plano com limite + caminho de upgrade | ConsultModal → Cobrança | domain.test + UI |
| Checkout parcial, 1-12x, webhook assinado e idempotente, recibo do pago com restante, cancelar cobrança preservando o pago | `server/billing.ts`, Billing | domain.test + e2e (Stripe duplo) |
| Mercado Pago | `providers.ts` | só em código; sem teste de ponta a ponta (sem duplo) |
| CSV, relatório imprimível, backup JSON | Office, Report | e2e + domain.test |
| Relogar persiste; isolamento entre contas (404) | e2e | e2e + domain.test |
| i18n pt/en/es por bandeira | `src/i18n/*` | e2e (troca de idioma) |

## 7. Dores corrigidas (antes → depois)

Cliente só como tag → entidade vinculada ao processo; sem prazo → ciclo completo de prazos; cobrança sem cancelamento → cancelar pendente/parcial preservando pago/recibos; alerta sem ação → resolver/reabrir/virar prazo/abrir processo; sem backup → JSON da conta; recibo agora mostra pago e restante em aberto; onboarding guiado em 3 passos na Pauta vazia; busca/filtro por cliente, tribunal, etiqueta e situação.

## 8. Evidência sistêmica (dado criado, não seed)

`e2e/flow.spec.ts` percorre: landing (prova interativa) → cadastro → escritório com logo → cliente com foto → CNJ com dígito errado bloqueado sem perder o digitado → CNJ válido → vínculo ao cliente → pauta/detalhe → atualizar (movimentação nova + alerta pendente) → alerta vira prazo → remarcar → prazo manual cancelado com confirmação → concluir → tela Prazos (concluídos/cancelados) → editar cliente e "ver processos" → cobrança parcial (Stripe duplo) → webhook assinado, repetido (duplicado) e inválido (400) → recibo com restante → cancelar cobrança preservando o recibo → CSV/backup/relatório → sair e relogar → troca EN/ES/PT → segunda conta recebe 404 em processo, foto, prazo, recibo e logo → 390 px sem overflow e barra inferior ≥44 px. axe (serious/critical) em landing, pauta, prazos, clientes, cobrança, escritório.

## 9. Ecossistema / issues

Nada novo declarado: **não há webhook de saída** (movimentação/prazo → Nuncia), nem integração com Ostiva ou Iltro; portanto não consta em README e **nenhuma issue foi criada** (nenhuma dependência real de outro repo). O produto funciona sozinho.

## 10. QA (números exatos, 21/12/2026, Node 24.22.3)

- `npm run check`: verde (tsc cliente + servidor + eslint).
- `npm test`: 3 arquivos, **24 testes** passando (13 núcleo, 3 API, 8 domínio).
- `npm run build`: verde.
- `npm run test:e2e`: **1 teste** (jornada acima) passando, ~14 s.
- `format:check`: **não existe** script no projeto (registrado, não criado).
- Não verificado: consulta contra DataJud real (sem chave); Mercado Pago real; envio SMTP real; `prefers-reduced-motion` só por regra CSS global, sem asserção; alvos ≥44 px medidos só na barra inferior (demais por token `--target: 44px`).

## 11. Commits / merge / push

Autor Edson Cantuaria A. Neto, em português. Detalhes no `git log` da branch. Observação: o commit "API tipada, i18n…" falhou por um `pathspec` e o conteúdo entrou no commit seguinte ("controles próprios") — histórico um pouco fora de ordem, conteúdo íntegro. Grep anti-IA no diff staged: só falsos positivos de `cursor:` em CSS (`cursor: pointer/not-allowed`).

## 12. Prints

`capturas-depois/` (não versionado) e `docs/assets/` (versionado): landing-inicial-1440, landing-prova-1440, landing-390, login-1440, sistema-1440, alertas-1440, consulta-1440, andamento-1440, clientes-1440, prazos-1440, cobranca-1440, recibo-1440, escritorio-1440, sistema-390, detalhe-390, clientes-390, prazos-390, cobranca-390 (+ sidebar-recolhida-1440 só em `capturas-depois/`). Olhei landing (1440/390), sistema, andamento, alertas, prazos, cobrança, clientes, consulta e a sidebar recolhida; corrigi sobreposição do CNJ, seta de voltar no desktop, overflow de tooltip, passos da prova no celular. Não olhei um a um: login, recibo, escritório, clientes/prazos/cobrança 390.

## 13. Ressalvas / pendências

- Sem desfazer para "remover acompanhamento" e "remover cliente" (apenas confirmação com texto das consequências); arquivar e cancelar/concluir prazo têm "Desfazer".
- Landing sem foto por decisão (prova de interface); nenhum crédito de imagem.
- Domínio não registrado; INPI não verificado; parecer do agy é de segunda mão.
- Deploy, SMTP real, chaves de pagamento e DataJud real seguem pendentes de OK/chave.

## 14. Correção do coordenador (21/12/2026, branch `renovacao-correcao`)

1. Prova da landing: numeração (e o ícone de passo concluído) removida; os cinco rótulos ficam sempre em texto, estado ativo por filete e peso. No celular a fila rola na horizontal quando não couber e acompanha o passo atual (em pt-BR a 390 px cabe inteira no primeiro passo).
2. Filtros da Pauta: ficam visíveis a busca e o botão Filtros; os 4 combobox foram para uma gaveta; filtro fora do padrão vira chip removível, com "Limpar tudo".
3. Recolher lista: botão no cabeçalho da coluna da lista, sem sobrepor o detalhe; recolhida, sobra só a coluna do botão. O estado recolhido agora vale apenas a partir de 960 px (antes, persistido, escondia a lista no celular).
4. Avatar sem foto: iniciais em selo azul-tinta com filete latão. O "gradiente cinza" era a foto sintética do script de capturas; a seed de capturas agora cria os clientes sem foto (MD, PA). Com foto, a foto aparece (assertiva no e2e).

QA: `npm run check` verde; `npm test` 24/24; `npm run build` verde; `npm run test:e2e` 1/1, com assertivas novas (rótulos sem número, gaveta, chips, limpar tudo, recolher/expandir, foto na lista). Capturas regeneradas em `capturas-depois/` e `docs/assets/`. Olhadas: sistema e landing (1440/390); em capturas temporárias: lista recolhida, gaveta, chips a 390 e prova a 390.
