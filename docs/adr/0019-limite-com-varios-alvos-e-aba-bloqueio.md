# ADR 0019: limite com vários alvos e aba Bloqueio em três visões

Data: 20/12/2026 · Status: aceito · Complementa os ADRs 0015 e 0017

## Contexto

O limite de tempo (ADR 0017) tinha um alvo só (um app ou uma categoria). O StayFree junta vários apps e categorias num limite com um tempo só ("Instagram + TikTok = 30 min"). A aba Bloqueio também ficou longa, com dois modos de salvar.

## Decisão

- **`TimeLimitRule`** passa a `{ id, name?, targets[], dailyMs }`. O tempo é a soma do uso de todos os alvos; categoria continua sem os isentos (WhatsApp, bancos, mapas, protegidos) na soma e no bloqueio, com teste.
- **Compatibilidade:** o formato antigo `{ target, dailyMs }` continua sendo lido (banco, backup 5 e 6): vira um limite de um alvo só e ganha como `id` a chave que já tinha no snapshot (`app:<pacote>` ou `cat:<categoria>`). A coluna `time_limits_json` não mudou; ao regravar sai no formato novo. Limite novo tem `id = lim:<id>`.
- **Rigidez:** afrouxa tirar o limite, aumentar o tempo, tirar um alvo ou trocar "app inteiro" por "só vídeo curto". Endurece pôr limite, diminuir o tempo, juntar alvo. O nome não conta.
- **Snapshot:** formato intocado. Os alvos viram uma lista só de `apps` (app inteiro vence "só vídeo curto" quando o mesmo app aparece duas vezes). Por isso o Kotlin não mudou na leitura.
- **Aviso antes de estourar:** o Kotlin (`TimeLimitWarning`, `TimeLimitPolicy.dueWarnings`) posta uma notificação 5 min antes do limite (limite de até 10 min avisa na metade), uma vez por limite por dia, num canal próprio. Só dispara enquanto o app do limite está na frente (é quando o `TimeLimitGate` consulta o uso). Sem permissão de notificação não avisa e não atrapalha o bloqueio.
- **Primeiro limite sem contrato** mostra o passo "isso vira contrato de 21 dias" com botão de confirmação explícito. O contrato nasce com a lista da dívida padrão (Reels, Shorts, TikTok, Kwai instalados): sem isso um contrato só de limites ficava sem dívida e não dava para tirar o último limite.
- **Aba Bloqueio:** cartão de estado no topo ("Bloqueio ativo, X de Y regras", dívida de agora, o que está travado) e três visões: Limites, Recursos (cartões por rede com interruptores, mais categorias e outros apps) e Dívida. Um modo só de salvar: cada mudança mostra o efeito, confirma e vale. O único rascunho (a lista da dívida antes de assinar) mora fora da tela e não se perde ao trocar de aba.
- **Interruptor do limite:** desligar é afrouxar, então não desliga na hora: mostra a espera do contrato e agenda; o cartão passa a dizer "Desliga em dd/mm às hh:mm" e tocar de novo cancela o agendamento.
- **Recursos por rede:** catálogo em `src/features/usage-control/feature-catalog.ts`, com as opções futuras (histórias, Explorar, comentários) já descritas como `planned` e sem tela.

## Limites conhecidos

- "Tempo gasto hoje" por recurso (só Reels) não existe: o Android mede o app inteiro e a Accessibility só detecta. A tela mostra o tempo do app todo e diz isso.
- O aviso só sai com o app do limite na frente.
- Desligar o último limite de um contrato antigo sem nenhuma outra regra é recusado (contrato precisa de uma regra).
