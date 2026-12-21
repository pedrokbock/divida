package dev.pedro.divida.p1alarm

/** Lógica pura do alarme P1 (sem Android), testada na JVM. */
object P1AlarmLogic {
  /** Alarme que ficou pra trás por mais que isso (celular desligado) não toca mais. */
  const val BOOT_GRACE_MS = 2 * 60 * 1000L

  const val NOTIFICATION_ID_BASE = 7100

  /**
   * O alarme dispara 5 min antes do prazo (URGENT_BEFORE_MS em
   * src/features/notifications/schedule.ts). A tela mostra o prazo, então soma de volta.
   * Se mudar lá, mude aqui.
   */
  const val URGENT_LEAD_MS = 5 * 60 * 1000L

  /** Prazo da tarefa a partir da hora em que o alarme foi agendado. */
  fun dueAt(fireAt: Long): Long = fireAt + URGENT_LEAD_MS

  /** "18:00" no fuso dado (o do aparelho, na tela). */
  fun timeText(epochMs: Long, zone: java.util.TimeZone): String {
    val c = java.util.Calendar.getInstance(zone).apply { timeInMillis = epochMs }
    val h = c.get(java.util.Calendar.HOUR_OF_DAY).toString().padStart(2, '0')
    val m = c.get(java.util.Calendar.MINUTE).toString().padStart(2, '0')
    return "$h:$m"
  }

  /** "Vence agora", "Vence em 4 min", "Venceu há 3 min", "Venceu há 1h05". */
  fun statusText(dueAt: Long, now: Long): String {
    val diff = dueAt - now
    if (diff in -60_000L..60_000L) return "Vence agora"
    if (diff > 0) return "Vence em ${minutesText(diff)}"
    return "Venceu há ${minutesText(-diff)}"
  }

  private fun minutesText(ms: Long): String {
    val minutes = (ms / 60_000L).coerceAtLeast(1L)
    if (minutes < 60) return "$minutes min"
    val m = minutes % 60
    return if (m == 0L) "${minutes / 60}h" else "${minutes / 60}h${m.toString().padStart(2, '0')}"
  }

  /** Concluir: abre a rota de resolução já pedindo concluir. */
  fun completeLink(taskId: String): String = "divida://resolver/${encode(taskId)}?acao=concluir"

  /** Adiar: abre o detalhe da tarefa, onde fica o reagendamento. */
  fun postponeLink(taskId: String): String = "divida://tarefa/${encode(taskId)}"

  /** No boot: reagenda o que ainda está no futuro ou venceu há pouco (toca na hora). */
  fun shouldRestore(fireAt: Long, now: Long): Boolean = fireAt > now - BOOT_GRACE_MS

  /** Quando o alarme restaurado já passou, dispara em 1 s em vez de perder. */
  fun restoredFireAt(fireAt: Long, now: Long): Long = if (fireAt > now) fireAt else now + 1000

  fun notificationId(id: String): Int = NOTIFICATION_ID_BASE + (id.hashCode() and 0xFFFF)

  private fun encode(s: String): String = java.net.URLEncoder.encode(s, "UTF-8").replace("+", "%20")
}
