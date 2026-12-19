# Manutenção do bloqueio de Reels e Shorts

O serviço de Accessibility reconhece Reels e Shorts pelos elementos da tela (ids de view e rótulos). O Instagram e o YouTube mudam esses elementos sem aviso, então a detecção vai quebrar de vez em quando. Este documento é o roteiro pra perceber a quebra, reproduzir no teste e corrigir. Contexto do serviço: `docs/spikes/2b-accessibility.md`.

Regra que vale pra qualquer ajuste: **feed, direct, stories, perfil, explorar, página inicial, inscrições, busca e vídeo normal NUNCA bloqueiam**. Falso positivo é pior que falso negativo; na dúvida, o detector não bloqueia.

## Peças

| Peça                        | Onde                                                      | Papel                                                                             |
| --------------------------- | --------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Tela resumida               | `ScreenFixture.kt`                                        | Formato JSON comum das fixtures e das capturas.                                   |
| Fixtures                    | `modules/focus-guard/android/src/test/resources/screens/` | Um arquivo por tela, com o resultado esperado dentro.                             |
| `ScreenFixturesTest`        | `src/test/.../accessibility/`                             | Roda os detectores em todas as fixtures (teste parametrizado).                    |
| `ScreenSanitizer`           | `accessibility/`                                          | Tira dados pessoais antes de salvar uma captura.                                  |
| `A11yCaptures` / `...Store` | `accessibility/`                                          | Nome, rotação e limite das capturas; gravação em `filesDir/guard/a11y-capturas/`. |
| `DetectionStats`            | `accessibility/`                                          | Contadores por hora (evento `accessibility_stats`).                               |

## Formato da tela resumida

```json
{
  "schema": 1,
  "name": "instagram-reels-aba-ptbr-v309",
  "description": "Aba Reels aberta pela barra inferior",
  "package": "com.instagram.android",
  "appVersion": "309.0.0.40.113",
  "locale": "pt-BR",
  "category": "reels",
  "source": "manual",
  "expected": { "detected": true, "signals": ["aba:clips_tab"], "ambiguous": false },
  "nodes": [
    { "depth": 0, "cls": "android.widget.FrameLayout" },
    {
      "depth": 3,
      "id": "com.instagram.android:id/clips_tab",
      "cls": "android.widget.FrameLayout",
      "desc": "Reels",
      "selected": true
    }
  ]
}
```

- `name` tem que ser igual ao nome do arquivo sem `.json` (o teste confere).
- `category`: `reels` ou `shorts` (tem que detectar); `feed`, `direct`, `stories`, `perfil`, `explorar`, `home`, `inscricoes`, `video`, `busca` (nunca detecta, e o teste recusa `expected.detected: true` nelas).
- `expected.detected` é obrigatório; `signals` (sinais que precisam aparecer) e `ambiguous` são opcionais.
- Nós em largura, como o `NodeExtractor` lê: `id` (completo ou só o nome curto), `cls`, `desc` (content-description), `text`, `depth`. `visible` só aparece quando é `false`; `selected`, só quando é `true`.
- Capturas trazem ainda `capturedAt`, `source: "captura"`, `expected: null`, `category: null` e `observed` (o que o detector disse na hora).

## Capturar uma tela no celular

Precisa do dev build com o módulo atual e do serviço de Accessibility ligado.

1. Confirmar que o modo diagnóstico está ligado (`guardNative.getA11yDiagnostic().enabled`; padrão ligado). Se não estiver: `guardNative.setA11yDiagnostic(true)`.
2. Armar a captura: `guardNative.armA11yCapture(120)` (segundos, máximo 600). Por enquanto não tem botão na tela de Ajustes; dá pra chamar pelo console do Metro/dev menu, ou ligar a um botão no modo diagnóstico quando a frente de Ajustes entrar.
3. Abrir o Instagram ou o YouTube e ir até a tela problemática. Ficar uns 3 s em cada tela. Cada tela **diferente** vira um arquivo (no máximo um a cada 2 s por app). Cada captura gera também um evento `accessibility_capture_saved`.
4. Voltar ao Dívida. Listar com `guardNative.listA11yCaptures()` e ler com `guardNative.readA11yCapture(nome)`.
5. Tirar do celular pelo adb (o dev build é debuggable, então o `run-as` funciona):

   ```bash
   adb shell run-as dev.pedro.divida ls files/guard/a11y-capturas
   adb exec-out run-as dev.pedro.divida cat files/guard/a11y-capturas/captura-20261217-101530-123-instagram_reels.json > captura.json
   ```

6. Limpar depois: `guardNative.clearA11yCaptures()`. Desligar o diagnóstico desarma a captura.

Limites: 30 arquivos e 1 MB no total (as mais antigas saem), 96 KB por arquivo (passou disso, os nós invisíveis saem primeiro, depois o fim da lista).

### O que a captura guarda (privacidade)

- **Guarda:** id da view, classe, visível, selecionado, profundidade, palavras de interface conhecidas (vocabulário em `ScreenSanitizer.UI_WORDS`, pt-BR e inglês).
- **Texto do nó** (mensagens, legendas, comentários, nomes): só fica se todas as palavras forem de interface ("Comentários"). Senão vira `▢`.
- **Content-description:** palavra fora do vocabulário vira `▢` ("Foto do perfil de fulano" → "Foto do perfil de ▢"); máscaras seguidas viram uma só; acima de 60 caracteres vira `▢` inteiro. Palavra com `@`, `#`, link ou número sempre vira `▢`.
- Mesmo assim, **ler o arquivo antes de commitar** (o repositório é público). Se algo pessoal passou, apagar a linha e anotar a palavra no relatório pra melhorar o sanitizador.
- Se um rótulo de interface útil vier mascarado, acrescentar a palavra em `UI_WORDS` (nunca nomes de pessoas ou contas).

## Transformar a captura em fixture

1. Copiar o arquivo para `modules/focus-guard/android/src/test/resources/screens/` com nome descritivo: `<app>-<tela>-<idioma>-<versão>.json`, ex.: `instagram-reels-aba-ptbr-v412.json`.
2. Trocar `name` pelo nome novo (sem `.json`).
3. Preencher `category` e `expected` com o que **deveria** acontecer (não com o `observed`). Pode apagar `observed`.
4. Conferir `appVersion` (Ajustes > Apps > Instagram > versão), se veio vazio.
5. Rodar os testes (abaixo). Se falhar, é o caso que a correção tem que cobrir.

## Rodar os testes

```bash
cd android
./gradlew.bat :focus-guard:testDebugUnitTest
```

Relatório: `modules/focus-guard/android/build/reports/tests/testDebugUnitTest/index.html`. Cada fixture aparece como `ScreenFixturesTest > [nome-do-arquivo]` com cinco checagens: resultado esperado, categoria coerente, nome do arquivo, sanitizar não muda a decisão, e ida e volta do formato.

Corrigindo um detector:

- Prefira acrescentar um id novo como sinal (forte se for o player em tela cheia, médio se aparecer também em outras telas) a afrouxar uma regra.
- Nunca tire uma fixture de feed/direct que passou a falhar: a correção é que está errada.
- Toda correção tem que manter **todas** as fixtures verdes, inclusive as antigas (versões antigas do app ainda podem estar instaladas).

## Sinais de que um app mudou

1. **`accessibility_stats` com `ambiguous` subindo** e `detected` caindo pra perto de zero no alvo. Ambígua = aba Reels/Shorts selecionada sem nenhum id de player que confirme. É o sinal mais direto.
2. **`ambiguousSample`** mostra os sinais da última ambígua; se só aparece `rotulo:shorts`, o player perdeu os ids.
3. **`evaluated` alto e `blocked` zero** num dia com tarefa atrasada em que você abriu Reels/Shorts.
4. **Você conseguiu ver Reels/Shorts com dívida** (falso negativo) ou **foi bloqueado no feed/direct** (falso positivo: corrigir no mesmo dia, nem que seja desligando o sinal que causou).
5. Atualização recente do Instagram/YouTube na Play Store (conferir a data em Ajustes > Apps).

Os eventos ficam na tabela `guard_events` (o JS drena com `drainGuardEvents()`); pelo adb: `adb logcat -s DividaGuard`.

O `accessibility_stats` sai no máximo uma vez por hora (quando a hora vira, na próxima tela avaliada, ou quando o serviço é desligado). Só conta telas cuja árvore foi lida, ou seja, com o alvo bloqueado agora ou com o diagnóstico ligado. Os contadores ficam na memória: se o sistema matar o serviço, a hora corrente se perde.

## Saída pela aba Início

Ao bloquear Reels ou Shorts, o serviço toca na aba Início do app (o feed), pra que fechar a tela de bloqueio deixe a pessoa no feed em vez de voltar pros vídeos curtos. Os ids e rótulos da aba ficam em `accessibility/HomeTab.kt` (testes em `HomeTabTest.kt`). Se nada casar, o serviço aperta "voltar", como antes.

Pra saber qual caminho foi usado, veja o campo `exit` do evento `blocked_content` no Diagnóstico: `home_tab` (achou a aba) ou `back` (não achou). Muitos `back` seguidos = o app mudou o id ou o rótulo da aba: capture a tela e atualize o `HomeTab.kt`.

## Checklist manual mensal

Fazer no começo do mês e depois de toda atualização grande do Instagram ou do YouTube. Anotar a data e as versões dos apps.

Com uma tarefa atrasada (crie uma que vence em 2 minutos):

- [ ] Instagram, aba Reels: bloqueia.
- [ ] Instagram, Reel aberto a partir de um post do feed: bloqueia.
- [ ] Instagram, Reel recebido no direct e aberto: bloqueia.
- [ ] Instagram, feed rolando (com Reel no meio): **não** bloqueia.
- [ ] Instagram, direct (lista e uma conversa): **não** bloqueia.
- [ ] Instagram, stories, perfil (inclusive a grade de Reels do perfil) e explorar: **não** bloqueia.
- [ ] YouTube, aba Shorts: bloqueia.
- [ ] YouTube, Short aberto pela busca e pela prateleira da página inicial: bloqueia.
- [ ] YouTube, comentários abertos num Short: bloqueia.
- [ ] YouTube, página inicial, inscrições, busca e vídeo normal (retrato e tela cheia): **não** bloqueia.
- [ ] Concluir a tarefa: Reels e Shorts destravam.

Depois:

- [ ] Olhar os `accessibility_stats` da última semana: `ambiguous` perto de zero?
- [ ] Serviço de Accessibility continua ligado depois de reiniciar o celular?
- [ ] Para cada item que falhou: capturar a tela, virar fixture, corrigir, rodar os testes.
- [ ] Limpar as capturas e, se a calibração estiver estável, desligar o modo diagnóstico.
