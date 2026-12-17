// STUB do agente 6: substituir pela versão do agente 5 no merge.
package dev.pedro.divida.focusguard.timeline

import android.content.Context

// Tarefa atrasada, mostrada na tela de bloqueio.
data class OverdueTask(val id: String, val title: String, val dueAt: Long)

// Uma entrada da timeline: vale de `at` até a próxima.
data class TimelineEntry(
  val at: Long,
  val blockedPackages: List<String>,
  val blockedContent: List<String>,
  val overdue: List<OverdueTask>
)

// Versão mínima só pra compilar: nunca bloqueia nada (falha aberta).
object TimelineStore {
  @Suppress("UNUSED_PARAMETER")
  fun currentEntry(context: Context, nowWall: Long = System.currentTimeMillis()): TimelineEntry? = null
}
