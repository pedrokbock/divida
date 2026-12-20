# Dívida

App Android que junta tarefas e bloqueio de distração. Tarefa prometida que vence sem ser feita vira **dívida** e tranca os vídeos curtos: Reels, Shorts, TikTok e Kwai. Concluir a tarefa, ou arquivá-la com uma justificativa escrita, destranca. Feed, direct e o resto do YouTube nunca são bloqueados.

<!-- GIF: gravar no celular depois do teste da fase 2 e colocar aqui (ex.: docs/media/demo.gif). -->

> **GIF em breve:** criar uma tarefa, deixar vencer, ver o TikTok bloqueado e destravar concluindo.

> Em desenvolvimento. O bloqueio passou no teste do aparelho (fase 2, ADR 0010); tarefas, Controle de uso, agenda, voz e rotinas estão codados e esperando o teste no celular.

## Como funciona

- **Dois tipos de tarefa:** fim do dia (vence às 23h59) ou com horário (vence na hora marcada, no mínimo 1h depois de criada).
- **Rascunho de 1 hora:** logo depois de criada, a tarefa pode ser editada ou apagada. Depois vira promessa travada: não se apaga, só se conclui (ou se reagenda uma vez, antes de vencer).
- **Um degrau só:** qualquer tarefa atrasada bloqueia todos os vídeos curtos do contrato.
- **Acertos:** arquivar uma tarefa atrasada exige uma justificativa de 50+ caracteres e fica registrado.
- **Contrato de rigidez:** escolhe os alvos e trava por 21 dias. Endurecer vale na hora; afrouxar só depois da trava e com espera de 24h.
- **Controle de uso:** uma lista à parte, "sempre bloqueado", que vale sem tarefa e sem contrato (ADR 0011).
- **Criação rápida e voz:** escreve ou dita "pagar a luz amanhã às 10h" na tela Hoje e o prazo sai do texto.
- **Rotinas:** tarefas que se repetem nos dias escolhidos; a de amanhã já chega travada (ADR 0013).
- **Agenda:** lê a agenda do Android, sem login. Evento com `[foco]` no título tranca os vídeos curtos no horário dele (ADR 0012).

## Arquitetura

```
UI (Expo Router)  →  casos de uso (src/features)  →  rules-engine (TS puro)
                              │                               │
                       SQLite (Drizzle)             compila a timeline de bloqueio
                                                              │ snapshot JSON atômico
                                                              ▼
             módulo Kotlin focus-guard (fora do ciclo de vida do React Native)
   UsageStats · foreground service · tela de bloqueio · AccessibilityService
```

- **Rules-engine puro** (`src/core/rules-engine`): toda a regra de dívida em TypeScript sem React, Expo ou Node, com a fronteira garantida pelo ESLint. As funções recebem `now` como parâmetro, então os testes cobrem vencimentos, trava, contrato e timeline sem celular nem relógio falso.
- **Timeline compilada:** o JS calcula de antemão quando o bloqueio liga e desliga e grava um snapshot atômico (arquivo temporário + rename). O Kotlin só lê e aplica, então prazos que vencem com o app fechado continuam valendo. Snapshot ausente ou corrompido: **falha aberta**, nada é bloqueado e o evento fica registrado.
- **Módulo Kotlin local** (`modules/focus-guard`, Expo Modules API): detecta o app em primeiro plano, mantém o serviço vivo (boot, WorkManager), mostra a tela de bloqueio e, no build pessoal, lê a tela do Instagram e do YouTube por Accessibility pra barrar só Reels e Shorts.
- **Sem backend na v1:** tudo fica no aparelho, atrás de uma porta `SyncPort` (`NoopSync` hoje) pronta pra um servidor futuro.

Decisões registradas em [`docs/adr`](docs/adr); formato do snapshot em [`docs/timeline-snapshot.md`](docs/timeline-snapshot.md).

## Stack

- Expo SDK 58 (development build, sem Expo Go) · React Native · TypeScript estrito
- Expo Router · `expo-sqlite` + Drizzle ORM · Zod · date-fns · `expo-notifications` · `expo-calendar` · `expo-speech-recognition`
- Kotlin (módulo próprio) com testes JVM
- Jest · ESLint · Prettier · GitHub Actions · EAS Build

## Rodando

Requisitos: Node 24+, Android SDK, JDK 21 (`JAVA_HOME`) e um celular Android com depuração USB. O app usa módulo nativo próprio, então **não roda no Expo Go**: precisa do development build.

```bash
npm install
npm run android      # compila o dev build e instala no celular conectado
npx expo start       # só o Metro, com o dev build já instalado
```

Depois de instalar, a tela de permissões guia o acesso ao uso, a sobreposição, a bateria, as notificações e a acessibilidade.

## Qualidade

```bash
npm run check        # typecheck + lint + testes (Jest)
npm run format       # Prettier
```

Testes do módulo Kotlin, dentro de `android/` (gerado pelo `npx expo prebuild`):

```bash
./gradlew :focus-guard:testDebugUnitTest
```

O CI roda as duas coisas a cada pull request.

## Estrutura

```
src/app/               telas (Expo Router)
src/core/rules-engine/ regra de dívida em TypeScript puro
src/features/          casos de uso: tarefas, contrato, bloqueio, notificações
src/data/              schema do SQLite e repositórios (Drizzle)
src/sync/              SyncPort + NoopSync
modules/focus-guard/   módulo Kotlin de bloqueio
docs/                  ADRs, spikes e o contrato do snapshot
```
