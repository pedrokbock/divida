# Spike 2B: Accessibility para Reels e Shorts

Objetivo: provar que um `AccessibilityService` consegue reconhecer a tela de Reels do Instagram e a de Shorts do YouTube e barrá-las quando há tarefa atrasada, sem bloquear o feed, o direct, os stories e os vídeos normais. Base: `PROJETO.md` seções 3.2, 5.4 e 11.

**Só build pessoal.** A política da Play não aceita Accessibility para esse uso. O serviço fica separado do bloqueio de app inteiro (TikTok e Kwai) pra uma versão da loja sem Accessibility continuar possível.

## O que tem no código

Pacote `dev.pedro.divida.focusguard.accessibility` (em `modules/focus-guard/android/src/main/java/...`):

| Arquivo                                            | Papel                                                                                                             |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `ShortVideoAccessibilityService`                   | Recebe os eventos, junta os avisos, lê a tela, decide e bloqueia.                                                 |
| `NodeExtractor`                                    | Converte a árvore do Android numa lista de `ScreenNode` (até 400 nós, 40 níveis).                                 |
| `ScreenNode`                                       | Nó simplificado em Kotlin puro: id, classe, content-description, texto, visível, selecionado.                     |
| `InstagramReelsDetector` / `YoutubeShortsDetector` | Heurísticas de cada app, puras e testadas na JVM.                                                                 |
| `ScreenSummary` / `Throttle`                       | Resumo compacto da tela pro diagnóstico e limite de frequência.                                                   |
| `AccessibilityPrefs`                               | Flag do modo diagnóstico (SharedPreferences `focus_guard_accessibility`, chave `diagnostic_mode`, padrão ligado). |

Configuração: `res/xml/accessibility_service_config.xml` (só os pacotes `com.instagram.android` e `com.google.android.youtube`, eventos de troca de janela e de conteúdo, `flagReportViewIds`, `notificationTimeout` de 100 ms). Textos em `res/values/strings.xml`.

### Fluxo

1. O sistema avisa que a tela do Instagram ou do YouTube mudou.
2. Troca de janela agenda uma leitura em 150 ms (substituindo a da fila); mudança de conteúdo só agenda se não houver leitura na fila, em 500 ms. Ou seja: no máximo umas duas leituras da árvore por segundo, nunca uma por evento.
3. Na leitura: pega a entrada atual do `TimelineStore`. Se o alvo (`instagram_reels` ou `youtube_shorts`) não está em `blockedContent` e o diagnóstico está desligado, nem lê a árvore.
4. Roda o detector do app. Se detectou E o alvo está bloqueado: `GLOBAL_ACTION_BACK`, `BlockScreen.show(contexto, alvo, entry.overdue)` e evento `blocked_content` (`{"target","package","signals"}`). Debounce de 2 s entre bloqueios pra não entrar em laço.
5. Qualquer erro: não bloqueia e registra `accessibility_error` (no máximo um por minuto). Falha aberta, como o resto do módulo.

Outros eventos: `accessibility_connected` e `accessibility_disconnected`.

## As heurísticas (todas hipóteses a calibrar)

Escritas sem olhar o celular, a partir de nomes internos conhecidos dos apps. Regra: um sinal **forte** sozinho basta; sem forte, precisa dos **dois médios** juntos e nenhum veto. Em caso de dúvida, não bloqueia.

### Instagram (`InstagramReelsDetector`)

| Código | Tipo  | Sinal                                                                                                               |
| ------ | ----- | ------------------------------------------------------------------------------------------------------------------- |
| H1     | forte | Nó visível com id começando em `clips_viewer` (o Instagram chama Reels de "clips"; o pager vertical em tela cheia). |
| H2     | forte | Aba `clips_tab` da barra inferior, selecionada.                                                                     |
| H3     | médio | Outro id `clips_*` visível (curtir, autor). Sozinho não basta: Reel tocando dentro do feed pode ter ids parecidos.  |
| H4     | médio | Nó selecionado com rótulo "Reels", fora do perfil (a aba Reels do perfil é só uma grade).                           |
| H5     | veto  | Ids `row_feed*`, `direct_*`, `row_thread*`, `thread_*`, `inbox*` visíveis cancelam o caminho médio.                 |

Cuidado conhecido: no Instagram, ids com `reel` (ex.: `reel_viewer_*`) são dos **stories**. Por isso `reel` não é sinal no Instagram.

Decisão do spike: um Reel aberto a partir do direct ou do feed, em tela cheia (`clips_viewer`), **é bloqueado**. É vídeo curto e, depois dele, o app empurra o próximo. O direct em si continua livre. Se o Pedro preferir liberar o Reel mandado por amigo, trocar a regra H1 e anotar.

### YouTube (`YoutubeShortsDetector`)

| Código | Tipo  | Sinal                                                                                                                                         |
| ------ | ----- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| H1     | forte | Id começando em `reel_player`, `reel_watch`, `reel_recycler` ou `shorts_player` (o YouTube chama Shorts de "reel" por dentro).                |
| H2     | médio | Outro id com `reel` ou `shorts`, desde que não tenha `shelf`, `thumbnail` ou `carousel` (a prateleira de Shorts da página inicial não conta). |
| H3     | médio | Nó selecionado com rótulo "Shorts" (aba da barra inferior).                                                                                   |
| H4     | veto  | Ids `watch_player` ou `player_view` (player de vídeo normal) cancelam o caminho médio.                                                        |

Risco conhecido: boa parte da interface do YouTube é desenhada com Litho e pode vir sem ids. Se os eventos `accessibility_seen` mostrarem poucos ids, o caminho vai ser apoiar-se em content-descriptions (ex.: botões que só existem no Short, como "Remix") e mudar H1.

## Como ligar o serviço no Galaxy M35 (Android 16, One UI)

1. Instalar o dev build com o módulo novo (`npm run android`, pelo Pedro).
2. Ajustes > Acessibilidade > **Apps instalados** > **Dívida: bloqueio de Reels e Shorts** > ligar > Permitir.
3. Se o Android disser que a configuração é **restrita** (apps instalados fora da loja, Android 13+): Ajustes > Apps > Dívida > menu de três pontos > **Permitir configurações restritas**, e repetir o passo 2.
4. Na Samsung, colocar o Dívida como "Não otimizado" em Bateria, senão o sistema pode desligar o serviço. Conferir depois de reiniciar se o serviço continua ligado.

Para ver os eventos: ao vivo com `adb logcat -s DividaGuard`; no app, o `drainGuardEvents()` copia os eventos nativos para a tabela `guard_events` (`src/features/guard/events-sync.ts`) ao abrir e ao voltar pro primeiro plano.

## Roteiro de calibração

Fazer com o modo diagnóstico ligado (padrão) e sem tarefa atrasada (pra só observar, sem bloquear).

1. **Instagram, cada tela por uns 10 s**, anotando a hora: feed rolando (com um Reel aparecendo no meio), stories, direct (lista e uma conversa), um Reel recebido no direct, aba Reels (rolar uns 3), aba Reels do perfil, busca/explorar.
2. **YouTube**: página inicial com a prateleira de Shorts, aba Shorts (rolar uns 3), Short aberto pela prateleira, vídeo normal (tela cheia e retrato), busca, miniplayer.
3. **Ler os `accessibility_seen`** de cada tela. Cada um traz `summary` (ids e content-descriptions visíveis, `*` = selecionado), `detected` e `signals`. Para cada tela, conferir: telas de Reels/Shorts com `detected=true`; todas as outras com `detected=false`.
4. **Ajustar**: trocar os ids das hipóteses pelos reais. Os casos de teste agora são capturas da tela em JSON (fixtures em `src/test/resources/screens/`), ver `docs/manutencao-accessibility.md`; rodar `./gradlew.bat :focus-guard:testDebugUnitTest`.
5. **Testar com bloqueio**: criar uma tarefa que vence em 2 minutos e deixar vencer. Abrir Reels e Shorts (deve voltar e abrir a tela de bloqueio); abrir feed, direct, stories e vídeo normal (não pode acontecer nada). Conferir os `blocked_content`.
6. Repetir 1 a 5 depois de cada atualização do Instagram ou do YouTube.

## Critério do spike

- **Passa** se, num dia de uso normal, Reels e Shorts são barrados toda vez (meta: 100% nas aberturas pela aba e pela prateleira, e por Reel do direct) e **nenhum** falso positivo em feed, direct, stories e vídeos normais.
- **Medir quanto quebra**: anotar a versão do Instagram e do YouTube calibradas (Ajustes > Apps > versão) e, nas semanas seguintes, quantas vezes uma atualização quebrou a detecção e quanto tempo levou o ajuste. Isso decide se o Accessibility entra como produto na fase 5 do jeito que está.
- Bateria: comparar o consumo do Dívida em Ajustes > Bateria com o serviço ligado e desligado num dia típico.

## Riscos

- **Os apps mudam a interface**: ids somem ou mudam de nome a cada versão. Mitigação: modo diagnóstico, testes com resumos reais, regras com sinais fortes e médios.
- **Política da Play**: esse uso de Accessibility não é aceito. Fica só no build pessoal, instalado por adb.
- **Falso positivo** é pior que falso negativo (bloquear o direct faria o Pedro desligar o serviço). Por isso a regra de dúvida é não bloquear.
- **Desligar o serviço** é fácil em Ajustes. Sem root nada é inviolável; o `accessibility_disconnected` fica registrado e o `getPermissionStatus()` confere se o serviço está ligado pelo nome da classe (`Permissions.kt`).
- **Privacidade**: o resumo do diagnóstico não inclui o texto dos nós (no direct seria o conteúdo das mensagens), só ids e content-descriptions cortados em 30 caracteres. Content-descriptions podem conter nomes de usuário; tudo fica só no aparelho. Desligar o diagnóstico depois da calibração.
- **Custo**: leitura limitada a 400 nós e no máximo ~2 por segundo, só nos dois apps. Sem bloqueio ativo e sem diagnóstico, a árvore nem é lida.
- **Voltar pode não sair da tela** (ex.: Reels é a primeira tela do app). A tela de bloqueio cobre por cima; ao voltar pro app, o serviço detecta de novo depois do debounce de 2 s.
