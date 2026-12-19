# Checklist do teste fechado (rascunho)

Conta pessoal nova na Play precisa de **teste fechado com pelo menos 12 testadores, que fiquem inscritos por 14 dias seguidos**, antes de pedir acesso à produção. Conferir os números na Play Console no dia (a regra já mudou antes).

## Antes de abrir o teste

- [ ] Conta de desenvolvedor criada (US$ 25), identidade verificada, e-mail de contato próprio do app (não o pessoal).
- [ ] `eas.json` perfil `loja` gerando AAB (`npx eas-cli@latest build --platform android --profile loja`).
- [ ] Manifesto mesclado da loja conferido: sem `AccessibilityService` (`docs/variantes.md`).
- [ ] Decisões de permissão fechadas: `USE_EXACT_ALARM` x `SCHEDULE_EXACT_ALARM` e diálogo de bateria (`docs/loja/justificativas-permissoes.md`).
- [ ] Política de privacidade publicada numa URL pública.
- [ ] Formulário de segurança dos dados preenchido (`docs/loja/seguranca-dos-dados.md`).
- [ ] Declaração do serviço em primeiro plano `specialUse` com vídeo (não listado no YouTube) seguindo o roteiro.
- [ ] Classificação de conteúdo (questionário IARC), público-alvo, anúncios ("não"), acesso ao app (sem login).
- [ ] Ficha da loja: nome, descrição curta e longa (deixar claro que o app bloqueia TikTok e Kwai, não Reels/Shorts), ícone 512 px, imagem de destaque 1024x500, pelo menos 2 capturas de tela.
- [ ] Testar o AAB da loja num aparelho limpo: permissões, bloqueio do TikTok, apagar dados na hora.

## Testadores

- [ ] Lista de 12+ e-mails de contas Google (amigos, família; ideal 15 a 20 pra ter folga se alguém sair).
- [ ] Cada um aceita o convite pelo link de opt-in **e instala** o app (inscrito sem instalar pode não contar).
- [ ] Combinar que ninguém saia do teste antes dos 14 dias.
- [ ] Canal de feedback (formulário ou grupo) e lembrete de uso na semana 1 e 2.

## Durante os 14 dias

- [ ] Contador da Play Console subindo (dias com 12+ inscritos).
- [ ] Pelo menos uma atualização no meio do teste, corrigindo algo dos testadores (a Google pergunta isso no pedido de produção).
- [ ] Anotar feedbacks e o que mudou (vai pras respostas do pedido de acesso à produção).
- [ ] Acompanhar travamentos e ANRs no painel "Qualidade do Android".

## Pedido de acesso à produção

- [ ] Responder o questionário: como recrutou os testadores, o que aprendeu, o que mudou, por que está pronto.
- [ ] Depois de aprovado: lançamento em produção (pode começar com lançamento gradual).
- [ ] Atualizar `FASES.md` (fase 10).
