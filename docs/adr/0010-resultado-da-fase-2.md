# ADR 0010: resultado da fase 2 (spikes do bloqueio)

Data: 19/12/2026 · Status: aceito

## Contexto

A fase 2 existia pra responder uma pergunta: o bloqueio funciona de verdade no meu aparelho? Os dois spikes eram o bloqueio de app inteiro (2a) e o bloqueio de Reels e Shorts pelo Accessibility (2b). O código das duas rodadas foi integrado na branch `fase-2` e testado no Samsung M35 (Android 16) com um dev build.

## Resultado no M35

Funcionou:

- onboarding das permissões, criação de tarefa e horários;
- cobrança da tarefa vencida;
- bloqueio do app inteiro e bloqueio só dos Reels do Instagram, pela tela Controle de uso;
- detecção dos Reels pelo Accessibility (133 detecções no primeiro teste, antes de haver dívida).

Não testado nesta fase: o Motorola, o bloqueio depois de 2h com a tela apagada, a volta depois de reiniciar o celular e o APK pelo EAS (fica pra depois, sem data).

## Decisão

**Go.** O bloqueio funciona no M35, nos dois modos. A fase 2 fecha como está, e os problemas encontrados viram trabalho das próximas fases (lista abaixo). Nenhum deles impede o uso.

## Problemas encontrados no teste

1. **Visual:** o app está genérico e feio. Precisa de uma direção visual profissional, comparando alguns modelos antes de mexer.
2. **Tela de bloqueio:** a experiência é ruim. Melhorar a mensagem e o layout, e ter uma tela própria em vez da atual.
3. **Comportamento no Reels bloqueado:** ao tentar abrir de novo, a tela de bloqueio fecha e reabre em ciclo. O melhor seria voltar pro início do Instagram, sem obrigar a fechar o app.
4. **Permissões:** a tela precisa explicar melhor onde ir, com instruções pelo fabricante e pela versão do Android do aparelho.
5. **Permissões faltando:** o app deve pedir as permissões logo ao abrir e mostrar um alerta fixo no topo enquanto faltar alguma, como a maioria dos apps faz.
6. **Lista de apps:** a lista de apps instalados precisa pedir a permissão pra ver os apps, em vez de depender de alvos fixos.
7. **Controle de uso separado do contrato:** o bloqueio "sempre" (por exemplo, Reels bloqueado para sempre) deve funcionar como os apps de controle de uso, sem tarefa e sem assinar contrato. O contrato e a dívida continuam, mas como funcionalidade à parte. Isso revê parte do ADR 0009 e precisa de desenho antes de codar.
8. **Tarefas:** dá pra melhorar a usabilidade e acrescentar recursos. Levantar ideias antes.

## Consequências

- A fase 2 está concluída. O próximo passo é desenhar o item 7 (controle de uso separado) e a direção visual, que mexem em quase todas as telas.
- O ADR 0009 continua valendo até o novo desenho do controle de uso sair.
