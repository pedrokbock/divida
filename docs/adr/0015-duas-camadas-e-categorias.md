# ADR 0015: duas camadas no rules-engine e bloqueio por categoria

Data: 20/12/2026 · Status: aceito · Complementa os ADRs 0009 e 0011

## Contexto

O redesenho de 20/12/2026 (seção 4) separa **controle** (vale sempre) de **dívida** (liga só com tarefa vencida ou foco) e pede bloqueio por categoria de app, partindo da categoria do Android, com correção à mão e isentos que sempre ganham. O código já tinha regras `always` e `debt` (ADR 0009 e 0011), mas misturadas dentro de `ruleTargets`.

## Decisão

- **Camadas explícitas** em `src/core/rules-engine/layers.ts`: `controlRules` (tudo que é "sempre": lista do Controle de uso, regras "sempre" do contrato, categorias "sempre"), `debtRules` ("com dívida") e `layerTargets(entrada, dívida)`, que soma o controle com a dívida quando ela está ligada. `compileTimeline` usa isso. Concluir ou arquivar tira a dívida e sobra só o controle. Limite de tempo por dia entrou depois, no ADR 0017.
- **Formato do snapshot intocado** (`TIMELINE_SCHEMA_VERSION` continua 1). A categoria é expandida no JS em lista de pacotes; o Kotlin continua lendo só pacotes.
- **Contrato segura as duas camadas.** `Contract` ganha `categoryRules?: CategoryRule[]` (`{ category, when }`). `planContractChange` trata app e categoria juntos: pôr ou apertar vale na hora; tirar categoria ou trocar "sempre" por "com dívida" afrouxa (trava de 21 dias e espera de 24h). O Controle de uso da ADR 0011 (lista de apps, 10 s de espera) continua como está. **Não existe "Pausar tudo":** zerar regras e categorias também é afrouxar.
- **Categorias do produto:** jogo, rede social, vídeo, produtividade, outros. `categoryFromAndroid` converte `ApplicationInfo.category` (GAME, VIDEO, SOCIAL, PRODUCTIVITY; o resto vira "outros"); sem categoria do Android vale uma lista curta de pacotes conhecidos; **a correção manual vence**.
- **Isentos sempre ganham** (`isCategoryExempt`): os protegidos de `PROTECTED_PACKAGES`, a lista `EXEMPT_PACKAGES` (WhatsApp, mensagem, mapas, transporte, bancos) e qualquer app com categoria MAPS no Android. Nunca entram na expansão, mesmo com correção manual.
- **Instagram e YouTube** numa trava por categoria perdem só o vídeo curto (Reels, Shorts), nunca o app inteiro, pela regra de que feed, direct e o resto do YouTube não bloqueiam. Quem quiser o app inteiro faz regra por app.
- **Dados:** tabela `app_categories(package, android_category, manual_category)` (migração 0005) e coluna `contract.category_rules_json`. O JS sincroniza as categorias a cada snapshot por `listInstalledCategories` (módulo, sem ícones); `listInstalledApps` ganhou o campo `category`. Apps desinstalados saem da tabela, exceto os com correção manual.
- **Falha aberta:** JSON de categoria inválido ou erro de leitura valem como "sem regra por categoria".

## Consequências

- Mudança de categoria de um app (ou instalar um jogo novo) entra no próximo snapshot, que se recompila a cada mudança de tarefa, contrato ou correção.
- Um contrato só com regras por categoria é válido.
- O backup (formato 4) leva `categoryRules` e `app_categories`; backups 1 a 3 continuam importando.
- Sem baseline de dívida: com dívida, só zera o que está nas regras (contrato e categorias). `defaultRules` já põe os quatro vídeos curtos.
