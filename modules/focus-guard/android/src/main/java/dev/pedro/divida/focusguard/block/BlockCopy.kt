package dev.pedro.divida.focusguard.block

/**
 * Textos da tela de bloqueio, em Kotlin puro (testável na JVM). A tela
 * [BlockActivity] só desenha o que sai daqui.
 *
 * Dois casos:
 * - Com tarefa atrasada: a cobrança, com as tarefas e há quanto tempo venceram.
 * - Sem tarefa atrasada: bloqueio por regra "sempre" do Controle de uso.
 *
 * Reels e Shorts deixam voltar pro feed (o resto do app é livre). App inteiro
 * bloqueado não tem pra onde voltar: a saída é a tela inicial do Android.
 */
data class BlockCopy(
  val kicker: String,
  val title: String,
  val body: String,
  val tasks: List<TaskLine>,
  val primaryLabel: String,
  val secondaryLabel: String,
  /** true = a saída leva pra tela inicial do Android (app inteiro bloqueado). */
  val secondaryLeavesApp: Boolean,
  val footer: String,
) {
  data class TaskLine(val title: String, val late: String)

  companion object {
    fun build(reason: String, tasks: List<Pair<String, Long>>, now: Long, appLabel: String?): BlockCopy {
      val content = reason == "instagram_reels" || reason == "youtube_shorts"
      val kicker = when (reason) {
        "instagram_reels" -> "Reels do Instagram"
        "youtube_shorts" -> "Shorts do YouTube"
        else -> appLabel?.takeIf { it.isNotBlank() } ?: "App bloqueado"
      }
      val free = when (reason) {
        "instagram_reels" -> "O feed, os stories e o direct continuam livres."
        "youtube_shorts" -> "Os vídeos normais e a busca continuam livres."
        else -> null
      }
      val lines = tasks.map { (title, dueAt) -> TaskLine(title, lateText(dueAt, now)) }

      if (lines.isEmpty()) {
        return BlockCopy(
          kicker = kicker,
          title = "Bloqueado por você.",
          body = listOfNotNull("Uma regra do seu Controle de uso deixa isto sempre bloqueado.", free)
            .joinToString(" "),
          tasks = emptyList(),
          primaryLabel = "Abrir o Dívida",
          secondaryLabel = if (content) "Voltar pro feed" else "Sair do app",
          secondaryLeavesApp = !content,
          footer = "Pra mudar, abra o Controle de uso no Dívida.",
        )
      }

      val count = if (lines.size == 1) "uma tarefa atrasada" else "${lines.size} tarefas atrasadas"
      return BlockCopy(
        kicker = kicker,
        title = "Primeiro, a promessa.",
        body = listOfNotNull("Você tem $count.", free).joinToString(" "),
        tasks = lines,
        primaryLabel = "Resolver no Dívida",
        secondaryLabel = if (content) "Voltar pro feed" else "Sair do app",
        secondaryLeavesApp = !content,
        footer = "Libera quando você concluir ou arquivar com justificativa.",
      )
    }

    /** "Atrasada há 25 min", "Atrasada há 3h12", "Atrasada há 2 dias". */
    fun lateText(dueAt: Long, now: Long): String {
      if (dueAt <= 0L) return "Atrasada"
      val minutes = ((now - dueAt).coerceAtLeast(0L) / 60_000L)
      return when {
        minutes < 1 -> "Venceu agora"
        minutes < 60 -> "Atrasada há $minutes min"
        minutes < 24 * 60 -> {
          val h = minutes / 60
          val m = minutes % 60
          if (m == 0L) "Atrasada há ${h}h" else "Atrasada há ${h}h${m.toString().padStart(2, '0')}"
        }
        else -> {
          val days = minutes / (24 * 60)
          if (days == 1L) "Atrasada há 1 dia" else "Atrasada há $days dias"
        }
      }
    }
  }
}
