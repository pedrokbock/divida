# Dívida

App Android que junta tarefas e bloqueio de distração. Tarefa prometida que vence sem ser feita vira **dívida** e tranca os vídeos curtos (Reels, Shorts, TikTok, Kwai). Concluir a tarefa, ou arquivá-la com justificativa, destranca.

> Em desenvolvimento: fase 1 (ambiente e fundações).

## Stack

- Expo (development build, sem Expo Go) + React Native + TypeScript estrito
- Expo Router · `expo-sqlite` + Drizzle ORM · Zod · date-fns
- Módulo nativo próprio em Kotlin (`modules/focus-guard`) via Expo Modules API
- Jest, ESLint, Prettier, GitHub Actions, EAS Build

Tudo roda no aparelho: não há backend na v1.

## Rodando

Requisitos: Node 24+, Android SDK, JDK 17+ (`JAVA_HOME`), celular Android com depuração USB.

```bash
npm install
npm run android      # compila o dev build e instala no celular conectado
npx expo start       # só o servidor do Metro, com o dev build já instalado
```

## Qualidade

```bash
npm run check        # typecheck + lint + testes
npm run format       # Prettier
```

## Estrutura

```
src/app/              rotas (Expo Router)
src/core/rules-engine regra de dívida em TypeScript puro, sem imports de plataforma
src/data/             schema do SQLite (Drizzle)
src/sync/             SyncPort + NoopSync
modules/focus-guard/  módulo Kotlin de bloqueio
docs/adr/             decisões de arquitetura
```
