# Política de privacidade do Dívida (rascunho)

> Rascunho para a Play Store, variante `loja`. Antes de publicar: revisar com a política vigente, pôr a data, um contato de suporte (e-mail criado só para o app, nunca o pessoal) e hospedar numa URL pública (ex.: GitHub Pages do repositório).

Última atualização: [data]

## Resumo

O Dívida é um app de tarefas que bloqueia apps de vídeo curto quando você tem tarefa atrasada. **Tudo fica no seu aparelho.** O app não tem conta, não tem servidor, não envia seus dados para ninguém, não mostra anúncios e não usa ferramentas de análise ou rastreamento.

## Que dados o app guarda

No armazenamento privado do app, no seu celular:

- Tarefas que você cria (título, tipo, prazo, se foi concluída ou arquivada, justificativa de arquivamento).
- Histórico das tarefas (criada, reagendada, concluída, arquivada).
- O contrato de bloqueio (quais apps ficam bloqueados e até quando a regra fica travada).
- Ajustes (horário da notificação de manhã, lembretes ligados ou não).
- Registro técnico do bloqueio (serviço iniciado ou parado, app bloqueado, mudança de hora do aparelho), usado só para mostrar o histórico para você.

Nada disso sai do aparelho. O backup automático do Android está desligado para o app (`allowBackup=false`), então esses dados também não vão para o backup do Google.

## Que informações do aparelho o app lê

- **Qual app está aberto na tela** (permissão "Acesso ao uso"), para saber se é um app de vídeo curto que deve ser bloqueado. O app só compara o nome do pacote com a lista do seu contrato; não registra histórico de uso de outros apps além do evento "app bloqueado".
- Fabricante, modelo e versão do Android, mostrados na tela de permissões para ajudar no diagnóstico.

## Permissões e por quê

| Permissão                     | Para quê                                                                                           |
| ----------------------------- | -------------------------------------------------------------------------------------------------- |
| Acesso ao uso                 | Saber qual app está na frente para bloquear TikTok e Kwai quando houver dívida.                    |
| Sobrepor a outros apps        | Abrir a tela de bloqueio por cima do app bloqueado.                                                |
| Serviço em primeiro plano     | Manter o bloqueio funcionando com o app fechado, com uma notificação fixa visível.                 |
| Notificações                  | Notificação fixa do serviço, lembrete de manhã e avisos antes de uma tarefa vencer.                |
| Alarmes exatos                | Disparar os avisos de tarefa na hora certa.                                                        |
| Iniciar ao ligar o aparelho   | Religar o bloqueio depois de reiniciar o celular.                                                  |
| Ignorar otimização de bateria | Evitar que o sistema mate o serviço de bloqueio em segundo plano.                                  |
| Internet                      | Incluída pelo framework; o app não envia dados. Só abre links no navegador quando você toca neles. |

Todas são opcionais: sem elas o app funciona como lista de tarefas, só não bloqueia.

## Compartilhamento

O app não compartilha, vende nem transfere dados para terceiros.

## Apagar seus dados

Em **Ajustes > Dados > Apagar todos os meus dados**, digitando APAGAR, o app para o serviço de bloqueio, cancela as notificações e apaga tudo o que guardou. Desinstalar o app ou usar "Limpar dados" nos ajustes do Android tem o mesmo efeito.

## Crianças

O app não é direcionado a menores de 13 anos.

## Mudanças

Mudanças nesta política aparecem nesta página, com a data atualizada.

## Contato

[e-mail de suporte do app]
