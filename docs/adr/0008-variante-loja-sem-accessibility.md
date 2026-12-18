# ADR 0008: variante loja sem Accessibility

Data: 17/12/2026 · Status: proposto

## Contexto

O bloqueio de Reels e Shorts depende do `ShortVideoAccessibilityService` (spike 2B). A política da Play não aceita Accessibility para esse uso (o serviço não é ferramenta de acessibilidade), e o módulo `focus-guard` declarava o serviço sem condição no próprio manifesto, então ele ia em qualquer APK. A fase 10 pede uma versão para a loja sem Accessibility, sem perder o build pessoal.

## Decisão

- Duas variantes escolhidas pela variável de ambiente `DIVIDA_VARIANT` (`pessoal` ou `loja`; vazia = `pessoal`; outro valor derruba o build). O `app.config.js` lê a variável, põe a variante em `extra.variant` e liga o config plugin local `plugins/with-divida-variant.js`.
- Na loja, o plugin põe no manifesto do app um `<service ... tools:node="remove">` para o serviço de Accessibility; o Gradle tira o serviço ao juntar os manifestos. Na pessoal, o plugin garante que essa remoção não existe (o prebuild sem `--clean` reaproveita o manifesto anterior).
- O manifesto do módulo não muda: outras frentes mexem nele, e o plugin cobre a remoção sem conflito.
- O JS lê a variante (`src/features/variant`) e esconde na loja os alvos Reels/Shorts do contrato e a permissão de acessibilidade.
- "Apagar todos os meus dados" tem espera por variante: na hora na loja, 24h na pessoal (a mesma espera do afrouxar do contrato).

## Consequências

- A classe Kotlin do serviço, o `accessibility_service_config.xml` e as strings continuam compilados no APK da loja, sem nenhuma declaração no manifesto que os use. O Android só liga Accessibility declarado no manifesto, então o código fica morto. Se a revisão da Play reclamar de código morto, o próximo passo é mover o pacote `accessibility` para um source set só do build pessoal.
- Na loja, Instagram e YouTube não são bloqueados: só TikTok e Kwai (app inteiro). O degrau único fica mais fraco na versão pública, e é isso que a loja permite.
- As duas variantes usam o mesmo pacote (`dev.pedro.divida`): não convivem no mesmo celular. Trocar de variante é reinstalar.
