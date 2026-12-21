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
  /** Qual das três versões da tela desenhar. */
  val kind: Kind = Kind.DEBT,
  /** Só no [Kind.LIMIT]: "1h05 de 1h" e a fração usada (0..1) da barra. */
  val limitSummary: String? = null,
  val limitFraction: Float = 0f,
) {
  enum class Kind { DEBT, LIMIT, RULE }

  /** Tarefa atrasada do snapshot (id, título, prazo em epoch ms). */
  data class BlockTask(val id: String, val title: String, val dueAt: Long)

  /** [concludeLink] e [archiveLink] são os deep links de resolução; null sem id. */
  data class TaskLine(
    val id: String,
    val title: String,
    val late: String,
    val concludeLink: String? = resolveLink(id, RESOLVE_CONCLUDE),
    val archiveLink: String? = resolveLink(id, RESOLVE_ARCHIVE),
  )

  /** Limite de tempo por dia estourado (ADR 0017): nome, limite e uso do dia, em ms. */
  data class LimitInfo(val label: String, val limitMs: Long, val usedMs: Long)

  companion object {
    const val RESOLVE_CONCLUDE = "concluir"
    const val RESOLVE_ARCHIVE = "arquivar"

    /**
     * Deep link que abre o Dívida direto na rota de resolução da tarefa:
     * `divida://resolver/<taskId>?acao=concluir|arquivar` (docs/tela-de-bloqueio.md).
     * O Kotlin não abre o banco: só emite o link com o id que veio no snapshot.
     * Id vazio = sem link (a tela não mostra os botões).
     */
    fun resolveLink(taskId: String, action: String): String? {
      if (taskId.isBlank()) return null
      val encoded = java.net.URLEncoder.encode(taskId, "UTF-8").replace("+", "%20")
      return "divida://resolver/$encoded?acao=$action"
    }

    /** "1h20", "45 min", "menos de 1 min". */
    fun durationText(ms: Long): String {
      val minutes = ms.coerceAtLeast(0L) / 60_000L
      return when {
        minutes < 1 -> "menos de 1 min"
        minutes < 60 -> "$minutes min"
        else -> {
          val m = minutes % 60
          if (m == 0L) "${minutes / 60}h" else "${minutes / 60}h${m.toString().padStart(2, '0')}"
        }
      }
    }

    /**
     * Linha "quanto você já usou hoje" (sem dívida). [foregroundMs] null = não deu
     * pra medir (sem "Acesso ao uso"): não inventa número, devolve null e a tela
     * não mostra a linha. [wholeApp] false quando o bloqueio é só de Reels/Shorts:
     * o Android não separa esse tempo do resto do app, e o texto diz isso.
     */
    fun usageLine(appLabel: String?, foregroundMs: Long?, opens: Int, wholeApp: Boolean): String? {
      if (foregroundMs == null) return null
      val name = appLabel?.takeIf { it.isNotBlank() } ?: "este app"
      if (foregroundMs < 60_000L) {
        return "Hoje você usou $name por menos de 1 min."
      }
      val times = if (opens <= 0) "" else if (opens == 1) ", com 1 abertura" else ", com $opens aberturas"
      val head = "Hoje você já usou $name por ${durationText(foregroundMs)}$times."
      return if (wholeApp) head else "$head O Android mede o app inteiro, não só os vídeos curtos."
    }

    fun build(
      reason: String,
      tasks: List<BlockTask>,
      now: Long,
      appLabel: String?,
      limit: LimitInfo? = null,
    ): BlockCopy {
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
      val lines = tasks.map { TaskLine(it.id, it.title, lateText(it.dueAt, now)) }

      if (lines.isEmpty() && limit != null) {
        val name = limit.label.takeIf { it.isNotBlank() } ?: appLabel?.takeIf { it.isNotBlank() } ?: "este app"
        return BlockCopy(
          kicker = kicker,
          title = "Limite de hoje atingido.",
          body = listOfNotNull(
            "Você usou $name por ${durationText(limit.usedMs)} hoje e o limite é ${durationText(limit.limitMs)}. Volta amanhã.",
            free,
          ).joinToString(" "),
          tasks = emptyList(),
          primaryLabel = "Abrir o Dívida",
          secondaryLabel = if (content) "Voltar pro feed" else "Sair do app",
          secondaryLeavesApp = !content,
          footer = "O limite está no contrato: aumentar ou tirar espera a trava e 24h.",
          kind = Kind.LIMIT,
          limitSummary = "${durationText(limit.usedMs)} de ${durationText(limit.limitMs)}",
          limitFraction = limitFraction(limit.usedMs, limit.limitMs),
        )
      }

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
          kind = Kind.RULE,
        )
      }

      val count = if (lines.size == 1) "uma tarefa atrasada" else "${lines.size} tarefas atrasadas"
      return BlockCopy(
        kicker = kicker,
        title = "Primeiro, a promessa.",
        body = listOfNotNull("Você tem $count.", "Resolva e o app libera.", free).joinToString(" "),
        tasks = lines,
        primaryLabel = "Resolver no Dívida",
        secondaryLabel = if (content) "Voltar pro feed" else "Sair do app",
        secondaryLeavesApp = !content,
        footer = "Libera quando você concluir ou arquivar com justificativa.",
        kind = Kind.DEBT,
      )
    }

    /** Fração do limite já usada, travada em 0..1 (a barra nunca passa da borda). */
    fun limitFraction(usedMs: Long, limitMs: Long): Float =
      if (limitMs <= 0L) 1f else (usedMs.coerceAtLeast(0L).toFloat() / limitMs.toFloat()).coerceIn(0f, 1f)

    /** Cabeçalho do cartão de dívida: "1 em atraso", "3 em atraso". */
    fun debtCountText(count: Int): String = "$count em atraso"

    /** Linha "e mais N" quando há mais tarefas que cabem na tela; null se cabem todas. */
    fun moreText(total: Int, shown: Int): String? =
      if (total > shown) "e mais ${total - shown}…" else null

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
