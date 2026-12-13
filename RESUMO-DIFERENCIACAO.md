# Dozra — restauração da identidade declarada (13/12/2026)

Conceito restaurado: a capa dos autos na estante — campo couro/ferrugem
profundo #5C2410/#3E170A dominante na landing (lombadas da estante ao
fundo), capa monumental em papel #F5EFE3 com lombada costurada, número CNJ,
classe/assuntos/órgão/partes (dados fictícios rotulados) e lacre circular
#8C2F0E que assenta girando. Source Sans 3 como única família. App logado:
estante couro à esquerda, superfícies em neutro quente #EDE9E4/#FAF8F5,
ferrugem #A63D14 em ação/foco/lacre, estados declarados (oliva, ocre,
vinho) sempre com ícone + rótulo. Mobile 390: capa e estante reconhecíveis
na primeira tela, barra inferior em couro profundo.

Divergência resolvida: a identidade declarada em docs/decisions.md e na
fila (couro, lacre, Source Sans 3) estava implementada como neutro
enterprise branco/Inter; foi restaurada sem inventar identidade nova.

Referências (princípio, sem copiar visual/copy/métricas): DataJud/CNJ
(número único → capa e metadados do tribunal); Escavador
https://apps.apple.com/br/app/consultar-processo-escavador/id1206044185
(monitoramento com notificação de atualização).

Verificação: npm run check verde (tsc + eslint), npm test 16/16, npm run
build verde, npm run screenshots regenerou capturas (landing/estante
olhadas), npm run test:e2e 1/1 após ajuste de seletor estrito duplicado
("Nota salva." aparece em status e toast; assertiva mantida com .first()).

Régua de beleza (autoavaliação): 8,9/10. Portão Gemini: pendente.
