# ADR 0011: Controle de uso separado do contrato

Data: 19/12/2026 · Status: aceito · Revê o ADR 0009

## Contexto

No teste da fase 2 (ADR 0010), o Pedro pediu pra bloquear, por exemplo, os Reels pra sempre, sem tarefa e sem contrato, como num app de controle de uso. No ADR 0009 toda regra morava no contrato: sem assinar nada não bloqueava, e uma regra "sempre" ficava presa à trava de 21 dias.

## Decisão

Opção A da proposta de 19/12, escolhida pelo Pedro: duas listas independentes.

- **Sempre bloqueado (Controle de uso):** lista de `UsageRule { packageName, label, scope }`, gravada em `settings` na chave `usage_control.rules` (JSON). Vale sem contrato e sem tarefa. Pôr app ou trocar pra app inteiro vale na hora. Tirar app ou trocar pra só vídeo curto também vale na hora, depois de 10 s de espera na tela (`USAGE_LOOSEN_DELAY_MS`), pra não ser no impulso.
- **Só com tarefa atrasada (dívida):** as regras do contrato, com a trava de 21 dias e a espera de 24h pra afrouxar. Regra nova entra como "com dívida". A lista não pode ficar vazia com contrato valendo.
- **Timeline:** `mergeUsageRules` junta as duas listas antes de `ruleTargets`. A regra do Controle vale como "sempre" e, se o app está nas duas, fica o mais rígido. O formato do snapshot não muda; o Kotlin não muda.
- **Dados antigos:** nada é convertido. Uma regra "sempre" que já estava no contrato continua lá, travada como antes, e a tela mostra a escolha de "quando" só nela, pra poder afrouxar pelo caminho normal.
- **Backup:** sai junto com as outras chaves de `settings`, sem mudar o formato.
- **Falha aberta:** JSON ausente, corrompido ou inválido vira lista vazia e um aviso no log.

## Consequências

- O contrato vira opcional: quem só quer bloquear Reels não precisa assinar nada.
- O Controle de uso não tem trava. Quem quiser travar uma regra põe o app também na lista da dívida (ou espera a opção de travar o Controle pelo contrato, que ficou pra depois).
- A dívida por ausência (ADR 0007) continua contando só com contrato ativo.
