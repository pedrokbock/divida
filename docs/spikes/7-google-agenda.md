# Spike 7: login Google e leitura da agenda no aparelho

> **Superado em 20/12/2026 pelo ADR 0012:** a agenda é lida do próprio Android com o `expo-calendar`, sem login. Este spike fica como registro.

Objetivo: provar que o app lê o Google Agenda (só leitura) no Galaxy M35, sem backend, e que continua lendo **por uma semana sem pedir login de novo** (critério de pronto da fase 7 em `FASES.md`).

O que já está pronto e não depende do spike:

- Regra do `[foco]` no rules-engine (`src/core/rules-engine/focus.ts`) e junção na timeline.
- Porta `CalendarPort` (`src/features/calendar/calendar-port.ts`) com `NoopCalendar` (padrão) e `FakeCalendar` (testes e dev). Com `EXPO_PUBLIC_FAKE_CALENDAR=1` no `.env` local, o app usa uma agenda de demonstração com um evento de foco valendo agora.
- Cache da janela hoje até +7 dias na tabela `settings` (`calendar.cache`), lido pelo snapshot do bloqueio. Sem rede, vale o último cache.
- Seção "Agenda" na aba Hoje.

O spike só precisa entregar uma classe `GoogleCalendar implements CalendarPort` e trocar a instância em `src/features/calendar/port.ts`.

## Pergunta zero: precisa mesmo de OAuth?

O Google Agenda já sincroniza com o provedor de agenda do Android (`CalendarContract`). Ler dali, com a permissão `READ_CALENDAR` (via `expo-calendar`), **não precisa de Google Cloud, OAuth, SHA-1 nem token**, e funciona offline. Custos: a sincronização depende do app Google Agenda do aparelho (atraso de alguns minutos, conta tem que estar marcada pra sincronizar), e a permissão é sensível na Play Store (fase 10, pode exigir justificativa).

**Recomendação:** testar isso primeiro (meio dia). Se os eventos `[foco]` aparecem em poucos minutos depois de criados no computador, o OAuth vira opcional. O resto deste documento é o plano caso o Pedro prefira a API do Google (dados direto da fonte, `syncToken`, independente do app de agenda).

## Plano A: Google Identity no aparelho (Play Services)

- **Tipo de cliente:** OAuth **Android** no Google Cloud, com o pacote `dev.pedro.divida` e o SHA-1 do certificado. Um cliente por certificado (debug local e build do EAS). Precisa também de um cliente **Web** criado no mesmo projeto (algumas bibliotecas exigem o `webClientId`, mesmo sem backend).
- **Escopo:** `https://www.googleapis.com/auth/calendar.readonly`, e nada mais (só `openid`/`email` se a biblioteca exigir).
- **Biblioteca candidata:** `@react-native-google-signin/google-signin` (tem config plugin, funciona com dev build, não funciona no Expo Go, o que não importa aqui). Fluxo: `signIn()` uma vez, pedir o escopo extra, e a cada sincronização `getTokens()` devolve um access token novo em silêncio.
- **Guarda do refresh token:** nesse fluxo o app **não guarda refresh token**: quem guarda e renova é o Google Play Services, ligado à conta do aparelho. O app só segura o access token em memória (dura cerca de 1 h). Nada vai pro SQLite nem pro snapshot.
- **Conferir na versão instalada** (`npx expo install` resolve a versão do SDK 58; ler a doc dela antes): o nome exato das funções de escopo extra e se a versão gratuita cobre o fluxo de autorização.

## Plano B: AppAuth com PKCE

Só se o plano A falhar (ex.: `getTokens()` passa a pedir login depois de dias).

- Cliente OAuth Android com "esquema de URI personalizado" ligado nas configurações avançadas (o Google desliga por padrão em clientes novos); redirect `dev.pedro.divida:/oauth2redirect`.
- Biblioteca candidata: `react-native-app-auth` (AppAuth-Android, PKCE). Conferir se tem config plugin mantido pro SDK 58; o `expo-auth-session` também serve, mas o redirect pelo navegador no Android é a parte frágil.
- **Guarda do refresh token:** `expo-secure-store` (Android Keystore), nunca no SQLite, no snapshot, em log ou no Git. Ao revogar ou dar `invalid_grant`, apagar e mostrar "entrar de novo" na tela de ajustes.

## Armadilha do refresh token (os dois planos)

Com o app OAuth em modo **Testing** e público **Externo**, o Google invalida a autorização depois de **7 dias**. É exatamente o critério da fase. Saída pra uso pessoal: **publicar o app OAuth em produção sem verificação** (aparece o aviso "app não verificado", limite de 100 usuários). O `calendar.readonly` é escopo sensível: a verificação de verdade só importa na fase 10.

## Roteiro do spike

1. Pedro cria o projeto no Google Cloud, liga a Google Calendar API, configura a tela de consentimento (Externo, só o próprio e-mail como testador) e cria os clientes (ver abaixo).
2. Instalar a biblioteca (`npx expo install ...`), configurar o plugin no `app.json`, `npm run android`.
3. Tela temporária em Ajustes: "Conectar Google Agenda" → login → listar eventos de hoje a +7 dias via `GET https://www.googleapis.com/calendar/v3/calendars/primary/events?singleEvents=true&orderBy=startTime&timeMin=...&timeMax=...`.
4. Mapear pro `CalendarEvent`: `id` da instância (recorrências já expandidas com `singleEvents=true`), `summary` → `title`, `start.dateTime`/`end.dateTime` → epoch ms; `start.date` (dia inteiro) → `allDay: true`. Ignorar eventos cancelados e os que o Pedro recusou.
5. Publicar o app OAuth em produção e anotar a data. Deixar o app sincronizando ao abrir (já está no `bootstrap.ts`) por **7 dias seguidos**, com reinício do celular no meio.
6. Critério de pronto: no 8º dia, abrir o app e a agenda sincronizar sem pedir login. Registrar o resultado aqui e, se o plano escolhido mudar a arquitetura, num ADR.

## O que precisa do Pedro

- **Conta Google Cloud** (gratuita) e um projeto novo, com a Google Calendar API ativada e a tela de consentimento configurada.
- **SHA-1 dos certificados**, um cliente Android por certificado:
  - debug local: depois do `npm run android`, `cd android && ./gradlew signingReport` (ou `keytool -list -v -keystore android/app/debug.keystore -alias androiddebugkey -storepass android`);
  - build do EAS: `npx eas-cli@latest credentials` → Android → keystore → SHA-1.
- Decidir entre ler a agenda do aparelho (`READ_CALENDAR`, sem OAuth) e a API do Google.
- Nada disso vai pro Git: IDs de cliente não são segredo, mas ficam em `.env` local por padrão; `google-services.json` e keystore já estão no `.gitignore`.
