package dev.pedro.divida.focusguard.timeline

// Espelho em Kotlin do TimelineEntry do rules-engine (docs/timeline-snapshot.md).
// Cada entrada vale do instante `at` (epoch ms, relógio de parede) até a próxima.
data class TimelineEntry(
  val at: Long,
  /** Apps bloqueados inteiros (ex.: TikTok, Kwai). */
  val blockedPackages: List<String>,
  /** Conteúdos bloqueados pelo serviço de Accessibility (ex.: "instagram_reels"). */
  val blockedContent: List<String>,
  /** Tarefas atrasadas, mostradas na tela de bloqueio. */
  val overdue: List<OverdueTask>,
  /**
   * Apps do contrato, com ou sem dívida: sem dívida, abrir um deles passa pela
   * tela de atrito. Snapshot antigo sem o campo vira lista vazia (sem atrito).
   */
  val watchedPackages: List<String> = emptyList(),
  /**
   * Limites de tempo por dia do contrato que vale (ADR 0017). Snapshot antigo sem o
   * campo vira lista vazia (sem limite).
   */
  val timeLimits: List<TimeLimit> = emptyList(),
  /**
   * Só em memória (nunca vem do arquivo): limites já estourados hoje, calculados por
   * [dev.pedro.divida.focusguard.guard.TimeLimitPolicy]. Os pacotes e conteúdos deles já
   * estão somados em [blockedPackages] e [blockedContent].
   */
  val limitHits: List<LimitHit> = emptyList(),
) {
  /** true se a entrada bloqueia alguma coisa. */
  val blocksSomething: Boolean
    get() = blockedPackages.isNotEmpty() || blockedContent.isNotEmpty()
}

/** Limite de tempo por dia: o tempo soma o uso dos [apps] e, ao estourar, cada um é barrado. */
data class TimeLimit(
  val id: String,
  /** Nome pra tela de bloqueio ("Instagram", "Jogos"). */
  val label: String,
  val dailyMs: Long,
  val apps: List<LimitApp>,
)

/** [content] nulo = barra o app inteiro; senão só esse conteúdo ("instagram_reels", "youtube_shorts"). */
data class LimitApp(val packageName: String, val content: String? = null)

/** Limite que já estourou hoje, com o tempo usado até agora. */
data class LimitHit(
  val id: String,
  val label: String,
  val dailyMs: Long,
  val usedMs: Long,
  val apps: List<LimitApp>,
)

/** Limite que chegou perto de estourar (aviso antes do bloqueio). */
data class LimitWarning(
  val id: String,
  val label: String,
  val dailyMs: Long,
  val usedMs: Long,
) {
  val leftMs: Long get() = dailyMs - usedMs
}

data class OverdueTask(
  val id: String,
  val title: String,
  /** Prazo da tarefa (epoch ms). */
  val dueAt: Long,
)

/** Parâmetros da tela de atrito (campo `friction` do snapshot). */
data class FrictionConfig(
  /** Respiro: quanto tempo o botão de seguir fica travado. */
  val delayMs: Long = DEFAULT_DELAY_MS,
  /** Depois de seguir, por quanto tempo o mesmo app abre sem atrito. */
  val graceMs: Long = DEFAULT_GRACE_MS,
) {
  companion object {
    const val DEFAULT_DELAY_MS = 10_000L
    const val DEFAULT_GRACE_MS = 15 * 60_000L
    /** Limites aceitos; fora deles vale o padrão (valor estranho no arquivo não trava ninguém). */
    const val MAX_DELAY_MS = 60_000L
    const val MAX_GRACE_MS = 24 * 60 * 60_000L
  }
}

/** Snapshot inteiro já validado. */
data class Timeline(
  val version: Long,
  val generatedAtWall: Long,
  /** Ordenadas por `at` crescente. */
  val entries: List<TimelineEntry>,
  val friction: FrictionConfig = FrictionConfig(),
)
