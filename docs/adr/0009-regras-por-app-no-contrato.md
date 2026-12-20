# ADR 0009: regras por app no contrato (tela Controle de uso)

Data: 18/12/2026 · Status: aceito

## Contexto

No primeiro teste no M35, o Pedro assinou o contrato e mesmo assim abriu o Instagram e o TikTok sem bloqueio. Os dados do aparelho mostraram o motivo: a única tarefa estava no prazo, então não havia dívida, e o contrato só bloqueava com dívida. O detector do Reels funcionou: 133 detecções, todas com `targetBlocked=false`.

O pedido dele foi além disso:

- escolher quais apps controlar, entre os instalados;
- em cada app, bloquear inteiro ou só os Reels/Shorts;
- poder deixar um app bloqueado mesmo sem tarefa pendente.

O contrato antigo tinha alvos fixos (`apps`: TikTok e Kwai; `content`: Reels e Shorts), todos ligados só pela dívida.

## Decisão

- O contrato guarda `rules: AppRule[]`, uma regra por app: `{ packageName, label, scope: 'app' | 'short_video', when: 'always' | 'debt' }` (`src/core/rules-engine/rules.ts`).
- `short_video` só existe pra Instagram e YouTube, os apps que o Accessibility sabe ler. Ficam fora do contrato o próprio Dívida, os ajustes, o telefone e a tela inicial.
- **Rigidez:** pôr app, trocar pra `app` ou trocar pra `always` endurece. O contrário afrouxa e segue a trava de 21 dias e a espera de 24h.
- **Timeline:** `ruleTargets` decide as listas do snapshot. O formato do snapshot não muda, então o Kotlin não mudou pra aplicar o bloqueio. O Kotlin ganhou só `listInstalledApps`, com `<queries>` pros apps da gaveta.
- **Dados antigos:** a coluna nova `rules_json` (migração 0003) guarda as regras; linha sem ela é convertida por `legacyRules`, tudo "com dívida". O backup subiu pro formato 2, e o formato 1 continua importando.
- O atrito continua só no TikTok e no Kwai.

## Consequências

- O Instagram pode ser bloqueado inteiro, o que desfaz a decisão de 16/12. Agora é escolha do usuário.
- Uma regra "sempre" bloqueia sem nenhuma tarefa. A dívida deixa de ser o único gatilho.
- A tela de atrito e o relatório continuam com a lista fixa de TikTok e Kwai.
