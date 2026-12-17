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

/** Snapshot inteiro já validado. */
data class Timeline(
  val version: Long,
  val generatedAtWall: Long,
  /** Ordenadas por `at` crescente. */
  val entries: List<TimelineEntry>,
)
