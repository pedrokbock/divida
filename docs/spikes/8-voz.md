# Spike 8: captura de tarefa por voz

Objetivo: escolher a biblioteca de reconhecimento de fala para ditar o título da tarefa em português do Brasil, num development build do Expo SDK 58 (RN 0.88, só New Architecture). Base: `PROJETO.md` seção 3.7 e `FASES.md` fase 8. Prazo e tipo continuam confirmados na tela.

Dados levantados em **17/12/2026** (registro do npm, API do GitHub e páginas citadas). Versões e issues mudam: conferir de novo antes de instalar.

## Candidatas

| Biblioteca                                                                     | Último release         | Repositório                                  | Como reconhece                                                                | Config plugin | New Architecture                                                                       |
| ------------------------------------------------------------------------------ | ---------------------- | -------------------------------------------- | ----------------------------------------------------------------------------- | ------------- | -------------------------------------------------------------------------------------- |
| [`expo-speech-recognition`](https://github.com/jamsch/expo-speech-recognition) | **58.2.0**, 06/12/2026 | ativo, ~700 estrelas, 54 issues abertas, MIT | `SpeechRecognizer` do Android (online ou no aparelho, Android 13+)            | sim           | módulo Expo (Expo Modules API), versão alinhada ao SDK (`@^57.0.0` para o SDK 57 etc.) |
| [`@react-native-voice/voice`](https://github.com/react-native-voice/voice)     | 3.2.4, **11/05/2022**  | **arquivado** (só leitura), ~2.100 estrelas  | `SpeechRecognizer` do Android                                                 | sim (antigo)  | módulo da arquitetura antiga; no RN 0.82+ dependeria da camada de interoperabilidade   |
| [`react-native-vosk`](https://github.com/riderodd/react-native-vosk)           | 2.2.0, 09/11/2026      | ativo, ~100 estrelas, 11 issues abertas, MIT | Vosk (Kaldi) **offline**, modelo empacotado no app                            | não informado | não confirmado                                                                         |
| [`whisper.rn`](https://github.com/mybigday/whisper.rn)                         | 0.7.4, 27/08/2026      | ativo, ~800 estrelas, 4 issues abertas, MIT  | whisper.cpp **offline**, modelo baixado/empacotado (dezenas a centenas de MB) | não informado | não confirmado                                                                         |

Sobre a New Architecture: o RN 0.82 passou a rodar **só** na New Architecture; `newArchEnabled=false` é ignorado, e a camada de interoperabilidade para módulos antigos fica "por tempo indeterminado", mas o anúncio não garante que módulos só da arquitetura antiga funcionem ([blog do React Native, 0.82](https://reactnative.dev/blog/2025/10/08/react-native-0.82), acesso em 17/12/2026). Por isso o `@react-native-voice/voice`, arquivado desde 2022, está fora.

### `expo-speech-recognition` em detalhe

Fonte: [README do repositório](https://github.com/jamsch/expo-speech-recognition), acesso em 17/12/2026.

- **Instalação:** `npx expo install expo-speech-recognition` e o plugin no `app.json`. Gera nativo, então pede novo dev build (`npm run android`); sem Expo Go, o que já é o caso do Dívida.
- **Config plugin:** `microphonePermission`, `speechRecognitionPermission` (iOS) e `androidSpeechServicePackages` (pacotes extras de reconhecimento visíveis para o app, por causa da visibilidade de pacotes do Android 11+).
- **Permissões:** `requestPermissionsAsync()` pede `RECORD_AUDIO` no Android. Nada de permissão especial.
- **pt-BR:** passa `lang: 'pt-BR'` no `start()`. O README não lista idiomas; o que vale é o que o aparelho tem. `getSupportedLocales()` (Android 13+) devolve os idiomas suportados e os instalados no aparelho.
- **Offline:** `requiresOnDeviceRecognition: true` faz o áudio não sair do aparelho, mas exige o modelo do idioma instalado; `androidTriggerOfflineModelDownload({ locale: 'pt-BR' })` abre o download (Android 13+). Reconhecimento contínuo e no aparelho são recursos do Android 13+. O M35 está no Android 16.
- **Dependência no Android:** no Android 13+ precisa do pacote "Reconhecimento e síntese de fala do Google" (`com.google.android.tts`) instalado e ativo; no 12 ou anterior, do app Google.
- **API:** `ExpoSpeechRecognitionModule.start/stop/abort` e o hook `useSpeechRecognitionEvent('result' | 'end' | 'error' | ...)`. `interimResults: true` mostra o texto enquanto fala. O evento `end` sempre vem por último, até depois de erro.

Sobre pt-BR no aparelho: a documentação do Android expõe `RecognitionSupport.getSupportedOnDeviceLanguages()` / `getInstalledOnDeviceLanguages()` e `triggerModelDownload`, mas não publica a lista de idiomas ([SpeechRecognizer](https://developer.android.com/reference/android/speech/SpeechRecognizer), [RecognitionSupport](https://developer.android.com/reference/android/speech/RecognitionSupport), acesso em 17/12/2026). **A confirmar no M35:** chamar `getSupportedLocales()` e ver se `pt-BR` aparece em instalados.

### As offline puras (Vosk, Whisper)

Funcionam sem Google e sem rede, mas o modelo vai dentro do APK ou é baixado à parte (dezenas a centenas de MB, conforme o modelo), a qualidade em pt-BR para frases curtas é pior que a do Google (Vosk) ou o custo de CPU e latência é maior (Whisper), e nenhuma das duas declara config plugin nem suporte à New Architecture. Para ditar um título de tarefa, não compensa.

## Recomendação

**`expo-speech-recognition`.** É a única mantida, alinhada ao SDK 58, com config plugin e no formato de módulo Expo. Usar o reconhecedor padrão (online, melhor qualidade) e, se `pt-BR` estiver instalado no aparelho, preferir `requiresOnDeviceRecognition` para o áudio não sair do celular. Falha (sem rede e sem modelo, permissão negada) não bloqueia nada: o campo de texto continua lá.

## Esboço da integração

### 1. Formulário de tarefa

- Botão de microfone ao lado do campo de título. Toque: pede `RECORD_AUDIO` na primeira vez, chama `start({ lang: 'pt-BR', interimResults: true, continuous: false })` e mostra o texto parcial no campo.
- No resultado final, passa o texto por `parseDictation(texto, now(), utcOffset())` (`src/features/voice/parse.ts`, já pronto e testado). O título limpo vai para o campo; `kind` e `dueAt` só **pré-selecionam** o tipo e o horário, com os trechos reconhecidos (`matches`) destacados ("entendi: amanhã, às 9h").
- O salvamento continua passando pelo `computeDueAt` do rules-engine: a regra de 1h de rascunho e o "fim do dia depois das 23h vale amanhã" não mudam. Se o horário sugerido for cedo demais, o formulário mostra o erro de sempre.
- Hook novo `src/features/voice/use-dictation.ts` encapsula o módulo (`start`, `stop`, `state`, `partial`, `error`) para a tela não falar direto com a biblioteca e para dar `jest.mock` fácil.

### 2. Notificação da manhã

Notificação não grava áudio: desde o Android 11 o microfone só funciona com o app visível (ou com serviço em primeiro plano do tipo microfone, que não vale a pena aqui). O caminho é uma ação **"Ditar"** na notificação das 8h (`expo-notifications`, categoria com botão que abre o app) que leva para uma rota leve, por exemplo `/tarefa/nova?voz=1`, que abre o formulário já ouvindo. A resposta em texto direto da notificação (já planejada) continua como está e também pode passar pelo `parseDictation`.

### 3. Configuração

```jsonc
// app.json → expo.plugins
[
  "expo-speech-recognition",
  { "microphonePermission": "O Dívida usa o microfone para você ditar o título da tarefa." },
]
```

Testes: o hook com o módulo mockado (eventos `result`/`error`/`end`), e o parser já tem testes unitários. Teste no aparelho: online, modo avião com modelo pt-BR instalado, modo avião sem modelo (deve cair no erro e deixar digitar).

## O parser (`src/features/voice/parse.ts`)

Função pura, sem pacote novo: `parseDictation(texto, now, fuso)` devolve `{ title, kind, dueAt, dayOffset, time, matches }`.

- Dia: "hoje", "amanhã", "depois de amanhã", dias da semana ("na sexta", "segunda-feira"; o dia de hoje conta, "próxima quinta" pula hoje).
- Horário: "18h", "18h30", "18:30", "18 horas", "às 6 da tarde", "9 e meia da noite", "meio-dia". Número solto ("2 pães") e "as 2 caixas" não viram horário.
- Fim do dia: "fim do dia", "final do dia", "meia-noite", ou "hoje" sem horário → `end_of_day`.
- Horário sem dia já passado hoje → sugere amanhã. Dia futuro sem horário → `timed` às 23h59 daquele dia (o tipo `end_of_day` só existe para hoje).

**Para o Pedro decidir:** o reconhecedor do Google às vezes escreve números por extenso ("às seis da tarde"). O parser só entende dígitos; se isso aparecer no M35, dá para acrescentar os números de um a vinte e quatro.
