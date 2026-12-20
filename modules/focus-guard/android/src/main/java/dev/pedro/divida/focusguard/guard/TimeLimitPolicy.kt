package dev.pedro.divida.focusguard.guard

import dev.pedro.divida.focusguard.timeline.LimitHit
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

  /** Limite estourado que barra [packageName] (app inteiro, ou só [content] quando informado). */
  fun hitFor(entry: TimelineEntry, packageName: String, content: String? = null): LimitHit? =
    entry.limitHits.firstOrNull { hit ->
      hit.apps.any { it.packageName == packageName && it.content == content }
    }
}
