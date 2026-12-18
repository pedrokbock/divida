# ADR 0003: histórico do contrato só de inserção

Data: 17/12/2026 · Status: aceito

## Contexto

O contrato de rigidez guarda o que é bloqueado (TikTok, Kwai, Reels, Shorts) e fica travado por 21 dias. Endurecer vale na hora; afrouxar só depois da trava e com espera de 24h. Isso cria contratos agendados para o futuro, que podem ser substituídos antes de valer (novo pedido de afrouxar, ou endurecer no meio da espera). A primeira versão marcava os agendamentos como cancelados no banco, o que espalhava a regra entre a camada de dados e o rules-engine.

## Decisão

- A tabela `contract` é **só de inserção**: cada pedido vira uma linha nova; nada é atualizado nem apagado.
- O rules-engine (`src/core/rules-engine/contract.ts`) decide o que foi cancelado: um contrato criado enquanto outro ainda estava agendado cancela esse agendamento (`effectiveHistory`). Vale o mais recente com `effectiveAt <= agora` entre os não cancelados.
- **Endurecer** (só adiciona alvos) vale na hora e **renova a trava de 21 dias**. Afrouxar (remove algum alvo) vale em `max(fim da trava, agora + 24h)` e o contrato novo trava 21 dias a partir daí. Repetir o contrato atual com um afrouxamento agendado só cancela o agendamento, sem renovar a trava.
- O contrato não guarda isentos (decisão de 17/12/2026): só é bloqueado o que está na lista de bloqueados.

## Consequências

- Uma regra só, pura e testada; o repositório só insere e lê.
- O histórico completo fica no aparelho, útil para o relatório e para auditar tentativas de afrouxar.
- A tabela cresce a cada pedido, mas o volume é de poucas linhas por mês.
- Quem lê o banco direto precisa passar pelo `effectiveHistory` para saber o que vale; ler a última linha não basta.
