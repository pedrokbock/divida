# Variantes de build: pessoal e loja

Decisão em `docs/adr/0008-variante-loja-sem-accessibility.md`.

| Variante  | Accessibility (Reels e Shorts) | Alvos do contrato           | Apagar todos os dados  |
| --------- | ------------------------------ | --------------------------- | ---------------------- |
| `pessoal` | sim                            | TikTok, Kwai, Reels, Shorts | pedido + espera de 24h |
| `loja`    | não (serviço tirado do APK)    | TikTok, Kwai                | na hora                |

A variante vem da variável de ambiente `DIVIDA_VARIANT`. Sem ela, vale `pessoal`, então `npm run android` continua igual. Valor diferente de `pessoal` ou `loja` derruba o build com erro.

## Como funciona

- `app.config.js` parte do `app.json`, lê `DIVIDA_VARIANT` (`plugins/variant.js`), grava `extra.variant` e adiciona o plugin `plugins/with-divida-variant.js`.
- O plugin mexe só no manifesto do app: na loja acrescenta `<service android:name="...ShortVideoAccessibilityService" tools:node="remove" />`; na pessoal tira essa linha se ela existir. O manifesto do módulo `focus-guard` fica como está.
- No JS, `src/features/variant` expõe `appVariant` e `variantFeatures` (lidos de `Constants.expoConfig.extra.variant`). Quem usa: tela de permissões (`PERMISSION_KEYS`), contrato (lista de alvos e texto), Ajustes e a tela de apagar dados.
- O que cada variante liga está numa tabela só: `VARIANT_FEATURES` em `src/features/variant/config.ts`.

## Gerar cada variante

Localmente (PowerShell):

```powershell
# pessoal (padrão)
npx expo prebuild --platform android --no-install
npm run android

# loja
$env:DIVIDA_VARIANT = 'loja'
npx expo prebuild --platform android --no-install
npx expo run:android
Remove-Item Env:DIVIDA_VARIANT
```

Na Git Bash: `DIVIDA_VARIANT=loja npx expo prebuild --platform android --no-install`.

Sempre rodar o prebuild depois de trocar a variante: o `android/` é gerado e guarda a variante do último prebuild. Depois do prebuild, recriar o `android/local.properties` (ver CLAUDE.md).

Na nuvem (EAS), perfis do `eas.json`:

| Perfil        | Variante | Saída                      | Uso                                      |
| ------------- | -------- | -------------------------- | ---------------------------------------- |
| `development` | pessoal  | APK com dev client         | desenvolvimento no celular               |
| `preview`     | loja     | APK interno                | conferir a versão da loja antes de subir |
| `pessoal`     | pessoal  | APK interno                | build pessoal instalado direto           |
| `loja`        | loja     | AAB, versão autoincrementa | Play Console (teste fechado e produção)  |
| `production`  | loja     | igual a `loja`             | nome padrão do EAS                       |

Exemplo: `npx eas-cli@latest build --platform android --profile loja`.

## Conferir que o serviço saiu

Depois do prebuild da loja:

1. `android/app/src/main/AndroidManifest.xml` tem a linha com `tools:node="remove"` para `ShortVideoAccessibilityService`.
2. Manifesto mesclado: em `android/`, `./gradlew.bat :app:processDebugMainManifest` e procurar `AccessibilityService` em `android/app/build/intermediates/merged_manifest/debug/processDebugMainManifest/AndroidManifest.xml` (caminho pode variar com a versão do AGP). Na loja não pode aparecer; na pessoal tem que aparecer uma vez, com `BIND_ACCESSIBILITY_SERVICE`.
3. No APK pronto: Android Studio > Build > Analyze APK > `AndroidManifest.xml`.

O teste `plugins/with-divida-variant.test.js` cobre a transformação do manifesto (loja, pessoal, troca de loja pra pessoal sem `--clean`).

## Limites conhecidos

- A classe Kotlin e os recursos do serviço (`accessibility_service_config.xml`, strings) continuam no APK da loja, sem uso. Ver ADR 0008.
- Mesmo pacote nas duas variantes: não convivem no mesmo aparelho.
