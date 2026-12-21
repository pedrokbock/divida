package dev.pedro.divida.focusguard.guard

import android.content.Context
import android.os.SystemClock
import dev.pedro.divida.focusguard.timeline.TimelineEntry

/**
 * Cola do limite de tempo por dia (ADR 0017) com o Android: lê o uso do dia no
 * UsageStats e entrega a entrada já com o bloqueio dos limites estourados. A conta
 * fica em [TimeLimitPolicy].
 *
 * Falha aberta: sem "Acesso ao uso", erro na consulta ou lista vazia, o limite não
 * bloqueia (nunca se inventa um tempo). O resultado fica em cache por [CACHE_MS]
 * pra o serviço (a cada ~500 ms) e o Accessibility não consultarem toda hora.
 */
object TimeLimitGate {
  private const val CACHE_MS = 2_000L

  private var cachedAt = -CACHE_MS
  private var cachedDay = -1L
  private var cachedPackages: Set<String> = emptySet()
  private var cachedUsage: Map<String, Long>? = null

  /**
   * [entry] com os limites estourados somados. Só consulta o uso se algum limite
   * mexe com [onlyPackage] (o app da frente); com [onlyPackage] nulo, consulta sempre
   * que houver limite.
   */
  @Synchronized
  fun effective(context: Context, entry: TimelineEntry, now: Long, onlyPackage: String? = null): TimelineEntry {
    val limits = entry.timeLimits
    if (limits.isEmpty()) return entry
    if (onlyPackage != null && !TimeLimitPolicy.touches(limits, onlyPackage)) return entry
    val usage = usageToday(context, TimeLimitPolicy.packagesOf(limits), now) ?: return entry
    // Aviso antes de estourar (uma vez por limite por dia). Nunca atrapalha o bloqueio.
    TimeLimitWarning.notifyDue(context, limits, usage, TimeLimitPolicy.startOfDay(now))
    return TimeLimitPolicy.apply(entry, TimeLimitPolicy.hits(limits, usage))
  }

  private fun usageToday(context: Context, packages: Set<String>, now: Long): Map<String, Long>? {
    val day = TimeLimitPolicy.startOfDay(now)
    val tick = SystemClock.elapsedRealtime()
    if (cachedUsage != null && day == cachedDay && packages == cachedPackages && tick - cachedAt < CACHE_MS) {
      return cachedUsage
    }
    val rows = try {
      UsageSummary.query(context, day, now, packages)
    } catch (e: Exception) {
      emptyList()
    }
    // Vazio = sem permissão ou erro: sem dado, não bloqueia (e não guarda no cache).
    if (rows.isEmpty()) {
      cachedUsage = null
      return null
    }
    val map = rows.associate { it.packageName to it.foregroundMs }
    cachedAt = tick
    cachedDay = day
    cachedPackages = packages
    cachedUsage = map
    return map
  }
}
