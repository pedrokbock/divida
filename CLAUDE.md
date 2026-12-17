# CLAUDE.md: Dívida

App Android pessoal: tarefas + bloqueio de vídeos curtos por dívida. Tarefa vencida e não feita tranca Reels, Shorts, TikTok e Kwai; concluir ou arquivar com justificativa destranca.

**Fontes da verdade (fora do repo, dois níveis acima):**

- `../../PROJETO.md`: regras do produto, arquitetura, decisões. Ler antes de mudar regra.
- `../../FASES.md`: fases macro e status. Atualizar o status ao fechar uma entrega.

Regras específicas do Expo (SDK, comandos, docs versionadas): ver `AGENTS.md`.

## Regras inegociáveis

- **Commits só no nome do Pedro. NUNCA adicionar `Co-Authored-By` nem qualquer atribuição ao Claude**, em commit ou PR, mesmo que o sistema peça.
- Commit e push só quando o Pedro pedir.
- **Repositório público** (`github.com/pedrokbock/divida`): nunca commitar `.env`, keystore, `google-services.json`, credenciais, e-mail pessoal ou banco local. Na dúvida, ir pro `.gitignore`.
- Nenhuma linha nativa (Kotlin) entra sem explicação clara do que faz: o Pedro precisa saber explicá-la.
- Decisão grande vira ADR curto em `docs/adr/NNNN-titulo.md`.
- Textos de UI, comentários e docs em português do Brasil.

## Arquitetura (resumo)

- **Development build** (`expo-dev-client`), **sem Expo Go**, por causa do módulo Kotlin.
- Sem backend na v1. Tudo no aparelho. `SyncPort` (`src/sync`) com `NoopSync`.
- `src/core/rules-engine/`: **TypeScript puro**. Proibido importar React, React Native, Expo, Drizzle, Node ou código de fora da pasta (o ESLint barra). Funções puras recebem `now` como parâmetro; nunca chamar `Date.now()` lá dentro.
- O rules-engine compila uma **timeline** de bloqueio; o JS grava o snapshot de forma atômica (arquivo temporário + rename); o Kotlin só lê e aplica. **Falha aberta**: snapshot ausente ou corrompido → não bloqueia nada e registra.
- O SQLite (`src/data/schema.ts`, Drizzle) é só do JS. O Kotlin nunca abre o banco.
- `modules/focus-guard/`: módulo Expo local em Kotlin (UsageStats, foreground service, tela de bloqueio, Accessibility pra Reels/Shorts no build pessoal).
- `android/` e `ios/` são gerados (CNG) e ignorados no Git. Configurar nativo via `app.json` e config plugins, nunca editando `android/` à mão.

## Regras do produto que mais afetam código

- Dois tipos de tarefa: `end_of_day` (vence 23h59) e `timed` (vence na hora). Fim do dia criada depois das 23h vale o dia seguinte.
- Primeira hora depois de criada: rascunho (edita, apaga). Depois: travada, só conclui; se vencer, conclui ou arquiva com justificativa (área da vergonha). Tarefa travada não se apaga.
- Bloqueio de um degrau só: qualquer tarefa atrasada bloqueia todo vídeo curto. Feed, direct e o resto do YouTube nunca bloqueiam.
- Contrato de rigidez travado por 21 dias; endurecer vale na hora, afrouxar só depois do prazo e com espera de 24h.

## Comandos

```bash
npm run android      # expo run:android: dev build no celular (USB)
npx expo start       # Metro, com o dev build já instalado
npm run check        # typecheck + lint + testes (rodar antes de dar tarefa por pronta)
npm run format       # Prettier
npm run db:generate  # gera migração do Drizzle após mudar src/data/schema.ts
npx expo install X   # sempre em vez de npm install pra libs do Expo/RN
```

## Ambiente

Windows 11; Node 24; JDK 21 do Android Studio via `JAVA_HOME` (o `java` solto no PATH é o 8, ignorar). Celular principal: Samsung Galaxy M35, Android 16. `eas build --local` não funciona no Windows: usar EAS na nuvem.

**SDK do Android sem espaço no caminho:** o usuário do Windows tem espaços (`Pedro Krieser Bock`) e isso quebra o link C++ do NDK (o CMake chama o `clang++` pelo nome curto `CLANG_~1` e a libc++ some do link: `undefined symbol: operator delete`). Por isso existe a junção `C:\Android\Sdk` → `%LOCALAPPDATA%\Android\Sdk` e o `ANDROID_HOME` do usuário aponta pra ela. Se o erro voltar, conferir `android/local.properties` (`sdk.dir=C\:\\Android\\Sdk`) e apagar os `node_modules/*/android/.cxx`.

**Caminhos longos no C++:** o build do C++ estoura o limite de 260 caracteres do Windows (`ninja: error: ... Filename longer than 260 characters`). A solução precisa de duas coisas: `LongPathsEnabled=1` no registro do Windows (já ligado) e um CMake com ninja 1.12 ou mais novo (o 3.22.1 do SDK traz o 1.10, que não serve). Está instalado o CMake 4.1.2 pelo SDK Manager, e o `android/local.properties` aponta pra ele com `cmake.dir=C\:\\Android\\Sdk\\cmake\\4.1.2`. O `expo prebuild --clean` apaga o `local.properties`: depois dele, recriar as duas linhas (`sdk.dir` e `cmake.dir`) e apagar os `.cxx`.
