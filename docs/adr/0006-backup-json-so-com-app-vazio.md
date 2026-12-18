# ADR 0006: backup em JSON, import só com o app vazio

Data: 17/12/2026 · Status: aceito

## Contexto

Sem backend, trocar de celular ou reinstalar o app perde tarefas, área da vergonha, contratos e o log de guarda. Um backup exportável resolve, mas um import livre seria a saída mais fácil das regras: exportar, editar o JSON (tarefa atrasada vira concluída, contrato afrouxado) e importar por cima.

## Decisão

- Exportar e importar um JSON versionado (`app: "divida"`, `formatVersion`), com todas as tabelas que importam pro usuário: tarefas, eventos de tarefa, contratos, log de guarda, uso diário e ajustes. Chaves de ajuste do aparelho (`guard.timeline_version`) ficam de fora.
- O import valida o arquivo inteiro antes de gravar (tipos, campos, coerência de status e datas, ids repetidos, eventos órfãos) e recusa formato mais novo que o app conhece.
- **O import só é permitido com o banco vazio** (sem tarefas, sem histórico de tarefas e sem contrato), ou seja, num aparelho novo ou depois de reinstalar. A conferência roda de novo dentro da transação que grava.
- O import fica registrado no log de guarda (`backup_imported`).
- Exportar grava o `.json` na pasta de documentos do app e compartilha o arquivo com `expo-sharing` (`application/json`). Se o compartilhamento de arquivo não estiver disponível ou falhar, o conteúdo vai como texto pelo `Share` do React Native.
- Importar: o usuário escolhe o arquivo com `expo-document-picker` (copiado pro cache e lido com `expo-file-system`) ou cola o texto. Os dois caminhos passam pela mesma validação e pela mesma regra do banco vazio. Arquivo acima de 20 MB é recusado sem ler.

## Consequências

- Importar por cima de dados existentes não existe: não há como "trocar" o estado atual por outro.
- Quem desinstala e importa um JSON editado ainda burla, mas desinstalar já burla o bloqueio (ADR 0001); o import fica no log.
- `expo-sharing` e `expo-document-picker` entram como dependências; o `expo-sharing` vai na lista de plugins do `app.json` e pede um novo development build.
