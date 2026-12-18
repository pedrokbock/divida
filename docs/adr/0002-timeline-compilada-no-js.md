# ADR 0002: timeline compilada no JS, snapshot atômico, falha aberta

Data: 17/12/2026 · Status: aceito

## Contexto

O bloqueio precisa continuar com o app fechado ou com o JS morto, então quem aplica é um serviço Kotlin. Mas a regra de dívida (vencimentos, trava de 1h, contrato de 21 dias) é a parte que mais muda e a que mais precisa de teste. Duplicar essa regra em Kotlin daria duas fontes da verdade, e o serviço nativo teria que abrir o SQLite, amarrando o formato das tabelas ao código nativo.

## Decisão

- O rules-engine (`src/core/rules-engine/timeline.ts`, TypeScript puro) compila uma **timeline**: uma entrada para agora e uma para cada instante futuro em que o estado muda (vencimento de tarefa aberta, contrato que passa a valer). Cada entrada traz os pacotes bloqueados, o conteúdo bloqueado (Reels, Shorts) e os títulos das tarefas atrasadas, que aparecem na tela de bloqueio.
- O JS (`src/features/guard/snapshot.ts`) recompila a cada mudança de tarefa ou de contrato e ao voltar pro primeiro plano, e grava o snapshot de forma **atômica**: escreve `timeline.json.tmp` e renomeia por cima de `timeline.json`. Uma gravação por vez, com número de versão crescente.
- O Kotlin (`modules/focus-guard/.../timeline/`) só lê: escolhe a última entrada com `at <= agora` e aplica. O Kotlin nunca abre o banco.
- **Falha aberta:** arquivo ausente, JSON inválido ou `schemaVersion` desconhecido → nada é bloqueado e fica registrado (`timeline_missing`, `timeline_invalid`). Como a troca do arquivo apaga o destino antes do rename, o último snapshot bom vale por mais 3 s se o arquivo sumir logo depois de lido.

Formato do arquivo: `docs/timeline-snapshot.md`.

## Consequências

- A regra fica em um lugar só, testada no Jest sem celular. O parser Kotlin tem testes próprios na JVM.
- Prazos que vencem com o app fechado funcionam, porque já estão pré-calculados nas entradas futuras.
- A timeline só expressa regras por horário. Regra por uso (ex.: 20 min de YouTube por dia) exigiria contador e lógica no Kotlin.
- O relógio de parede decide qual entrada vale; mudar a hora do aparelho burla, e a resposta é registrar (ADR 0001).
- Mudar o formato exige subir o `schemaVersion` nos dois lados ao mesmo tempo; versões desencontradas caem na falha aberta.
