# ADR 0004: Reels e Shorts via AccessibilityService, só no build pessoal

Data: 17/12/2026 · Status: aceito (calibração no aparelho pendente)

## Contexto

O alvo principal do app são os Reels do Instagram e os Shorts do YouTube, mas feed, direct e o resto do YouTube nunca podem ser bloqueados. O UsageStats só diz qual app está na frente, não qual tela; bloquear o Instagram inteiro está fora de questão. A única API que enxerga a tela de outro app sem root é o `AccessibilityService`, e a política da Play não aceita esse uso.

## Decisão

- Um `AccessibilityService` próprio (`modules/focus-guard/.../accessibility/`), restrito aos pacotes do Instagram e do YouTube, lê a árvore da tela com limite de frequência (no máximo umas duas leituras por segundo, até 400 nós) e roda detectores puros, testados na JVM.
- Heurística conservadora: um sinal forte basta; sem forte, precisa de dois médios e nenhum veto. Na dúvida, não bloqueia, porque falso positivo no direct faria o serviço ser desligado.
- Se detectou e o alvo está em `blockedContent` da timeline (ADR 0002): volta (`GLOBAL_ACTION_BACK`), mostra a tela de bloqueio com as tarefas atrasadas e registra `blocked_content`. Qualquer erro: não bloqueia e registra.
- **Modo diagnóstico** ligado por padrão: registra um resumo da tela (ids e content-descriptions cortados, nunca o texto das mensagens) pra calibrar os ids reais no aparelho. Desligar depois da calibração.
- **Só build pessoal**, instalado por adb. O bloqueio de app inteiro (TikTok, Kwai, por UsageStats) fica separado, pra uma versão da loja sem Accessibility continuar possível.

Detalhes, heurísticas e roteiro de calibração: `docs/spikes/2b-accessibility.md`.

## Consequências

- Os apps mudam a interface e a detecção vai quebrar de vez em quando; cada atualização pede nova calibração com o modo diagnóstico e casos de teste com resumos reais.
- Hoje o serviço está declarado no manifesto do módulo e vai em todo APK. Uma versão da loja vai precisar tirá-lo (config plugin ou variante de build).
- Desligar o serviço é fácil nos ajustes do Android; a resposta é registrar `accessibility_disconnected` e mostrar o estado na tela de permissões.
- No Android 13+ o app instalado fora da loja precisa de "Permitir configurações restritas" antes de ligar o serviço.
