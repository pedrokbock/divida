# ADR 0005: regras de prazo, reagendamento e arquivamento

Data: 17/12/2026 · Status: aceito

## Contexto

Com um degrau só de bloqueio, qualquer tarefa atrasada tranca todos os vídeos curtos. Cada saída da regra (mudar o prazo, arquivar, criar com prazo curto) vira um possível escape. Três pontos estavam abertos ou implícitos no `PROJETO.md` e precisavam de número fixo no rules-engine (`src/core/rules-engine/types.ts` e `task.ts`).

## Decisão

- **Reagendar uma vez por tarefa** (`MAX_RESCHEDULES = 1`), só com a tarefa travada e **antes** de vencer, para um prazo depois do atual, com registro em `task_events`. No rascunho não precisa: edita. Tarefa vencida não se reagenda: conclui ou arquiva.
- **Justificativa de arquivamento com pelo menos 50 caracteres** (`ARCHIVE_REASON_MIN_LENGTH`), sem contar espaços nas pontas e contando por ponto de código (um emoji vale 1). A tela usa a mesma contagem.
- **Tarefa com horário vence no mínimo 1 hora depois de criada.** O prazo precisa cair depois da janela de rascunho; senão a tarefa venceria enquanto ainda pode ser apagada, e apagar vira fuga da dívida. O seletor da tela só aceita a partir de 1h01 depois de agora.

## Consequências

- Um imprevisto real (o dentista remarcou) tem saída sem perdão automático, mas só uma vez e registrada.
- Arquivar custa um parágrafo curto: atrito suficiente para não virar o botão padrão, sem prender.
- Não dá para criar uma tarefa "para daqui a 10 minutos". Lembretes curtos ficam fora do escopo do app.
- Os três números são constantes do rules-engine com testes; mudar a regra é mudar a constante e o teste.
