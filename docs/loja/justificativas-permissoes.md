# Justificativas das permissões sensíveis (rascunho)

> Variante `loja` (sem Accessibility). Textos para colar na Play Console quando ela pedir declaração, e para a descrição da loja e o vídeo de demonstração. Conferir a política vigente no dia: algumas destas permissões têm regra própria e podem exigir mudança de código.

Funcionalidade principal declarada: **"o app bloqueia apps de vídeo curto escolhidos pelo usuário (TikTok, Kwai) enquanto ele tiver tarefas atrasadas"**. Toda permissão abaixo serve a isso ou aos lembretes de tarefa.

Regra geral de apresentação (prominent disclosure): cada permissão é pedida na tela de Permissões, com um texto que diz o que ela faz, antes de abrir o ajuste do Android, e só quando o usuário toca em "Conceder".

## PACKAGE_USAGE_STATS ("Acesso ao uso")

- **Para quê**: saber qual app está em primeiro plano, a cada meio segundo, para cobrir TikTok e Kwai com a tela de bloqueio quando houver tarefa atrasada.
- **Por que não há alternativa**: sem Accessibility (fora da loja por política), UsageStats é a única API pública que informa o app da frente.
- **Dados**: só o nome do pacote do app da frente, comparado na hora com a lista do contrato. Nada sai do aparelho.
- **Texto curto**: "O Dívida usa o Acesso ao uso para saber se o app aberto é um dos apps de vídeo curto que você escolheu bloquear enquanto tem tarefas atrasadas. A informação não sai do aparelho."
- **Risco**: permissão protegida, concedida pelo usuário nos ajustes. Apps de bem-estar digital e controle de tempo de tela usam; manter a funcionalidade de bloqueio bem visível na ficha da loja.

## SYSTEM_ALERT_WINDOW ("Sobrepor a outros apps")

- **Para quê**: no Android 10+, um serviço em segundo plano só pode abrir uma Activity se o app tiver essa permissão. É o que deixa a tela de bloqueio aparecer por cima do TikTok ou do Kwai.
- **Uso**: só a tela de bloqueio, em tela cheia, com botão para voltar à tela inicial. Sem bolhas, anúncios ou janelas flutuantes.
- **Texto curto**: "Permite abrir a tela de bloqueio por cima do app de vídeo curto bloqueado."

## FOREGROUND_SERVICE + FOREGROUND_SERVICE_SPECIAL_USE

- **Tipo**: `specialUse`, subtipo declarado no manifesto: "Bloqueio de foco escolhido pelo usuário: verifica o app em primeiro plano a cada meio segundo e cobre apps de vídeo curto com uma tela de bloqueio enquanto houver tarefas atrasadas."
- **Por que nenhum outro tipo serve**: não é mídia, localização, chamada, sincronização de dados, saúde nem `systemExempted`. O bloqueio precisa rodar continuamente enquanto o usuário usa outros apps; WorkManager e alarmes não reagem em menos de um segundo à abertura de um app.
- **Iniciado pelo usuário**: só depois de o usuário tocar em "Iniciar serviço"; notificação fixa visível e botão para parar na tela de Permissões.
- **Declaração na Play Console**: pede descrição e **link para vídeo** mostrando o uso. Roteiro do vídeo: criar tarefa com horário próximo, assinar contrato com TikTok, iniciar o serviço (mostrar a notificação), deixar a tarefa vencer, abrir o TikTok e ver a tela de bloqueio; concluir a tarefa e ver o TikTok liberado.
- **Risco**: a PROJETO.md já marca que não está confirmado se a Play aceita `specialUse` neste caso. É o maior risco da submissão.

## USE_EXACT_ALARM

- **Para quê**: disparar os avisos "1 hora e 15 minutos antes de vencer" e a notificação de manhã na hora exata.
- **Política**: a Play restringe `USE_EXACT_ALARM` a apps cuja função principal é alarme, timer ou calendário. Um app de tarefas com prazo pode ser recusado.
- **Proposta para a loja**: trocar por `SCHEDULE_EXACT_ALARM` (o usuário concede em Ajustes > Alarmes e lembretes; sem ela, os avisos usam alarme inexato e podem atrasar alguns minutos) ou justificar como "lembretes de tarefas com horário marcado pelo usuário". Decisão para o Pedro; hoje o `app.json` declara `USE_EXACT_ALARM` nas duas variantes.
- **Texto curto (se mantiver)**: "O Dívida é uma agenda de tarefas com prazo: avisa o usuário antes de cada tarefa vencer, no horário que ele marcou."

## REQUEST_IGNORE_BATTERY_OPTIMIZATIONS

- **Para quê**: pedir que o sistema não otimize o app, porque fabricantes como a Samsung matam serviços em primeiro plano e o bloqueio para sem aviso.
- **Política**: a Play só aceita o pedido direto (diálogo do sistema) para casos em que a função principal quebra com Doze/App Standby. Argumento: o bloqueio é a função principal e depende do serviço vivo.
- **Alternativa mais segura**: em vez do diálogo direto, abrir a lista de otimização de bateria (`ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS`), que não precisa desta permissão. Considerar para a loja.
- **Texto curto**: "Impede que o Android desligue o serviço de bloqueio em segundo plano, o que deixaria os apps de vídeo curto livres mesmo com tarefas atrasadas."

## Fora da loja

- **AccessibilityService**: removido da variante `loja` (ADR 0008). Não declarar.
- **QUERY_ALL_PACKAGES**: não usado. Se algum dia a lista de apps instalados entrar, usar `<queries>` com os pacotes alvo.
