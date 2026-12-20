# ADR 0014: Modelo de tarefas no estilo Todoist

Data: 20/12/2026 · Status: aceito

## Contexto

O redesenho de 20/12 (`REDESENHO-2026-12-20.md`, seções 5, 7 e 17) pede tarefas no nível do Todoist: projetos, seções, etiquetas, prioridade, sub-tarefas, tarefa sem data, data separada do prazo, desfazer conclusão e recorrência. O app só tinha título, tipo e um prazo obrigatório. A regra que não pode quebrar: a dívida (e o bloqueio) nasce do prazo final, e a trava de 1h, o arquivamento com justificativa e o reagendamento único seguem valendo.

## Decisão

**Dois campos de tempo.** `due_at` é o prazo final: único que gera dívida e entra na timeline; passa a aceitar nulo. `planned_at` é a data planejada: só organiza a semana, nunca cobra.

- **Sem data** (`due_at` nulo): a tarefa existe e não cobra. Nunca está vencida, não vira dívida, não entra na timeline, não avisa. Edita e apaga à vontade (não há dívida pra fugir). A primeira data que ganhar vira o prazo e ela passa a cobrar (não conta como reagendamento).
- **Só data, sem prazo: a data vale como prazo.** Resolvido na criação: o prazo é preenchido com o instante da data e `planned_at` nasce igual. Assim a regra "dívida só do `due_at`" não tem exceção escondida. Com `{prazo}` explícito, `due_at` é o prazo e `planned_at` a data.
- **Mudar a data planejada é livre** (`date_changed`): quantas vezes quiser, até com o prazo vencido, sem tocar no prazo nem contar reagendamento. **Reagendar o prazo** continua: 1 por tarefa, só travada e antes de vencer. Se `planned_at` era igual ao prazo, ela acompanha o reagendamento.
- **Desfazer conclusão** (`uncompleted`): livre por 5 min (`UNDO_WINDOW_MS`). Depois ainda desfaz, mas a tarefa volta ao que o relógio diz: prazo vencido = a dívida volta na hora; senão volta a aberta. Arquivada não volta (Acertos são definitivos). Desfazer a pai reabre os passos concluídos junto com ela.
- **Sub-tarefas** (`parent_id`): só a pai cobra. Passo de pai aberto nunca é vencido, dívida, timeline nem aviso. Concluir a pai conclui os passos abertos (em qualquer nível). Passo cujo pai não está aberto (concluído, arquivado, apagado) volta a ser tarefa comum, com o prazo dele. Pra não abrir brecha, tarefa com prazo já travada não vira passo de outra; em rascunho ou sem data, pode. Tirar do pai sempre pode.
- **Recorrência**: cada ocorrência é uma tarefa própria (`recurrence_id` = id da rotina, preenchido pelas rotinas do ADR 0013). Cada ocorrência vencida é uma dívida separada, que fica até concluir ou arquivar. Três dias sem estudar, três dívidas.
- **Organização livre**: projeto, seção, prioridade (P1 a P4, padrão P4) e etiquetas mudam a qualquer hora em tarefa aberta, sem tocar no prazo. Entrada é o projeto fixo (`id = 'inbox'`): não renomeia nem apaga, é criada na migração e garantida no boot (o "apagar dados" esvazia a tabela). Apagar projeto devolve as tarefas pra Entrada; apagar seção deixa as tarefas no projeto; apagar etiqueta tira ela das tarefas.
- **Dados**: tabelas `projects`, `sections`, `labels`, `task_labels`; `tasks` ganha `planned_at`, `project_id`, `section_id`, `parent_id`, `priority`, `recurrence_id`, `sort_order`. Sem chaves estrangeiras nas colunas novas (o `ALTER TABLE ADD` do SQLite não aceita `REFERENCES` com valor padrão): a integridade fica nos repositórios. A migração 0004 migra sem perda: o `due_at` antigo continua prazo e `planned_at` nasce igual. Como `due_at` perde o NOT NULL e recriar `tasks` obrigaria a soltar a tabela que `task_events` referencia, a migração troca a coluna (adiciona, copia, solta a antiga, renomeia).
- **Backup** sobe pro formato 3 (projetos, seções, etiquetas e etiquetas por tarefa; `due_at` nulo; campos novos). Formatos 1 e 2 seguem importando, com os padrões acima. Referências quebradas e ciclos de passos são recusados.

## Consequências

- O snapshot do Kotlin não muda: a timeline só tem tarefas com prazo que cobram, e `docs/timeline-snapshot.md` segue valendo.
- Quem lê `Task.dueAt` precisa tratar nulo. Telas de lista usam `TaskView.phase` (novo `'undated'`), `isStep` e `undoEndsAt`.
- Relatório ignora tarefa sem prazo e passos (só a pai foi dívida). Passo de pai arquivada é caso raro que o relatório não distingue.
- Mover uma tarefa pra ser passo é a única mudança "livre" que poderia esconder dívida; por isso a trava acima.
- Não há "sub-projetos" nem filtros personalizados (decidido pra depois).
