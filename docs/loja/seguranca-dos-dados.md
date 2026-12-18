# Formulário "Segurança dos dados" da Play Console (rascunho)

> Respostas propostas para a variante `loja`. Conferir os nomes exatos das perguntas na Play Console no dia do envio; a Google muda o formulário.

Base: pela definição da Play, dado **processado só no aparelho** e que nunca sai dele **não conta como coletado**. O Dívida não tem servidor, SDK de análise, anúncios nem crash reporting de terceiros.

## Coleta e compartilhamento

| Pergunta                                                                  | Resposta |
| ------------------------------------------------------------------------- | -------- |
| O app coleta ou compartilha algum dos tipos de dados de usuário exigidos? | **Não**  |

Com "Não", as seções de tipos de dados (localização, informações pessoais, atividade no app, apps instalados etc.) ficam vazias.

Pontos que o revisor pode questionar, e a resposta:

- **"Atividade no app / outros apps instalados"**: o app lê qual app está na frente (UsageStats), mas só no aparelho, para decidir o bloqueio; nada é transmitido. Continua "não coletado".
- **Tarefas digitadas pelo usuário**: ficam só no SQLite do app. Não coletado.

## Práticas de segurança

| Pergunta                                        | Resposta proposta                                                                                          |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Os dados são criptografados em trânsito?        | Não se aplica: nenhum dado é transmitido. (Se o formulário exigir resposta com "Não coleta", fica oculto.) |
| Você oferece uma forma de solicitar a exclusão? | Sim: Ajustes > Dados > Apagar todos os meus dados (na hora, na variante loja).                             |
| Segue a Política de Famílias?                   | Não (o app não é direcionado a crianças).                                                                  |
| Revisão de segurança independente?              | Não.                                                                                                       |

## Outros formulários da Play Console ligados a isso

- **Público-alvo e conteúdo**: 18+ ou 13+; sem apelo infantil.
- **Anúncios**: o app não contém anúncios.
- **Acesso ao app**: tudo funciona sem login; explicar ao revisor como provocar um bloqueio (criar tarefa com horário daqui a 2 minutos, assinar contrato com TikTok, esperar vencer, abrir o TikTok).
- **Permissões sensíveis e declarações**: ver `docs/loja/justificativas-permissoes.md`.
- **URL da política de privacidade**: publicar `docs/loja/politica-de-privacidade.md` numa página pública.

## Se algum dia entrar backup na nuvem ou sync

A resposta muda para "coleta": tarefas (conteúdo gerado pelo usuário) e atividade no app, com criptografia em trânsito e exclusão sob pedido. Revisar este formulário antes de publicar a versão que ligar o `SyncPort`.
