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
) {
  /** true se a entrada bloqueia alguma coisa. */
  val blocksSomething: Boolean
    get() = blockedPackages.isNotEmpty() || blockedContent.isNotEmpty()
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
