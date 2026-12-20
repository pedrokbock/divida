package dev.pedro.divida.p1alarm

/** Lógica pura do alarme P1 (sem Android), testada na JVM. */
object P1AlarmLogic {
  /** Alarme que ficou pra trás por mais que isso (celular desligado) não toca mais. */
  const val BOOT_GRACE_MS = 2 * 60 * 1000L

  const val NOTIFICATION_ID_BASE = 7100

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
