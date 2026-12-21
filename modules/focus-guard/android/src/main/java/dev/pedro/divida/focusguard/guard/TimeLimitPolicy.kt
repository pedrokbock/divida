package dev.pedro.divida.focusguard.guard

import dev.pedro.divida.focusguard.timeline.LimitHit
import dev.pedro.divida.focusguard.timeline.LimitWarning
import dev.pedro.divida.focusguard.timeline.TimeLimit
import dev.pedro.divida.focusguard.timeline.TimelineEntry
import java.util.Calendar
import java.util.TimeZone

/**
 * Parte pura do limite de tempo por dia (ADR 0017): quem estourou e o que isso
 * bloqueia. Sem Context nem UsageStats, pra testar na JVM. O tempo usado vem de
 * fora ([TimeLimitGate]), como mapa pacote -> ms no dia.
 */
object TimeLimitPolicy {
  /** Meia-noite local do dia de [now]. O limite zera aí. */
  fun startOfDay(now: Long, zone: TimeZone = TimeZone.getDefault()): Long =
    Calendar.getInstance(zone).apply {
      timeInMillis = now
      set(Calendar.HOUR_OF_DAY, 0)
      set(Calendar.MINUTE, 0)
      set(Calendar.SECOND, 0)
      set(Calendar.MILLISECOND, 0)
    }.timeInMillis

  /** Todos os pacotes que algum limite da entrada soma. */
  fun packagesOf(limits: List<TimeLimit>): Set<String> =
    limits.flatMapTo(LinkedHashSet()) { limit -> limit.apps.map { it.packageName } }

  /** O limite mexe com [packageName]? */
  fun touches(limits: List<TimeLimit>, packageName: String): Boolean =
    limits.any { limit -> limit.apps.any { it.packageName == packageName } }

  /** Tempo usado no limite: soma dos apps dele (app sem dado conta zero). */
  fun usedMs(limit: TimeLimit, usageMs: Map<String, Long>): Long =
    limit.apps.map { it.packageName }.distinct().sumOf { usageMs[it] ?: 0L }

  /** Limites que passaram do tempo. Chegar exatamente no limite estoura. */
  fun hits(limits: List<TimeLimit>, usageMs: Map<String, Long>): List<LimitHit> =
    limits.mapNotNull { limit ->
      val used = usedMs(limit, usageMs)
      if (used >= limit.dailyMs) LimitHit(limit.id, limit.label, limit.dailyMs, used, limit.apps) else null
    }

  /**
   * Entrada com os limites estourados somados ao bloqueio: app inteiro vai pra
   * [TimelineEntry.blockedPackages], conteúdo (Reels, Shorts) pra
   * [TimelineEntry.blockedContent]. Sem estouro devolve a própria entrada.
   */
  fun apply(entry: TimelineEntry, hits: List<LimitHit>): TimelineEntry {
    if (hits.isEmpty()) return entry
    val apps = hits.flatMap { it.apps }
    val packages = (entry.blockedPackages + apps.filter { it.content == null }.map { it.packageName }).distinct()
    val content = (entry.blockedContent + apps.mapNotNull { it.content }).distinct()
    return entry.copy(blockedPackages = packages, blockedContent = content, limitHits = hits)
  }

  /** Quanto falta pro limite estourar quando o aviso sai (5 min). */
  const val WARN_BEFORE_MS = 5 * 60_000L

  /**
   * Uso a partir do qual o aviso sai: 5 min antes do limite. Limite curto (até 10 min)
   * avisa na metade, pra o aviso não sair já no primeiro segundo.
   */
  fun warnAtMs(dailyMs: Long): Long =
    if (dailyMs > 2 * WARN_BEFORE_MS) dailyMs - WARN_BEFORE_MS else dailyMs / 2

  /**
   * Limites que já passaram do ponto do aviso e ainda não estouraram, e que ainda não
   * avisaram hoje ([alreadyWarned] = ids). Estourado não avisa: aí é o bloqueio.
   */
  fun dueWarnings(
    limits: List<TimeLimit>,
    usageMs: Map<String, Long>,
    alreadyWarned: Set<String>,
  ): List<LimitWarning> =
    limits.mapNotNull { limit ->
      val used = usedMs(limit, usageMs)
      if (limit.id !in alreadyWarned && used >= warnAtMs(limit.dailyMs) && used < limit.dailyMs) {
        LimitWarning(limit.id, limit.label, limit.dailyMs, used)
      } else {
        null
      }
    }

  /** Texto da notificação de aviso: "Instagram: faltam 5 min do limite de hoje (30 min)." */
  fun warningText(warning: LimitWarning): String {
    val minutes = ((warning.leftMs + 59_999L) / 60_000L).coerceAtLeast(1L)
    val total = warning.dailyMs / 60_000L
    return "${warning.label}: faltam $minutes min do limite de hoje ($total min)."
  }

  /** Limite estourado que barra [packageName] (app inteiro, ou só [content] quando informado). */
  fun hitFor(entry: TimelineEntry, packageName: String, content: String? = null): LimitHit? =
    entry.limitHits.firstOrNull { hit ->
      hit.apps.any { it.packageName == packageName && it.content == content }
    }
}
