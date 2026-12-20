package dev.pedro.divida.focusguard.guard

import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context

/** Uso de um app no dia: nome, tempo na frente e aberturas. */
data class DailyAppUsage(
  val packageName: String,
  val label: String,
  val foregroundMs: Long,
  val opens: Int,
)

/**
 * Uso do dia de todos os apps com ícone na gaveta, numa consulta só (aba Uso).
 * [msByHour] é o tempo somado de todos os apps em cada uma de 24 fatias iguais
 * do intervalo (null quando não foi pedido). Mesmo critério de [UsageSummary].
 */
data class DailyUsageResult(
  val totalMs: Long,
  val apps: List<DailyAppUsage>,
  val msByHour: List<Long>?,
)

object DailyUsage {
  const val SLICES = 24

  /**
   * Soma pura (JVM). [launchable] mapeia pacote -> nome; só esses apps entram
   * (o resto é serviço de sistema sem ícone, ou o próprio Dívida, já removido
   * de quem monta o mapa). [now] limita o fim das consultas: o futuro não conta.
   * Só entram apps com tempo maior que zero, do maior pro menor.
   */
  fun compute(
    events: List<UsageEventLite>,
    dayStart: Long,
    dayEnd: Long,
    now: Long,
    launchable: Map<String, String>,
    withHours: Boolean,
  ): DailyUsageResult {
    val end = minOf(dayEnd, now)
    if (end <= dayStart || launchable.isEmpty()) {
      return DailyUsageResult(0L, emptyList(), if (withHours) List(SLICES) { 0L } else null)
    }
    val packages = launchable.keys
    val apps = UsageSummary.aggregate(events, dayStart, end, packages)
      .filter { it.foregroundMs > 0L }
      .map { DailyAppUsage(it.packageName, launchable[it.packageName] ?: it.packageName, it.foregroundMs, it.opens) }
      .sortedWith(compareByDescending<DailyAppUsage> { it.foregroundMs }.thenBy { it.label.lowercase() })

    val hours = if (!withHours) null else {
      val step = (dayEnd - dayStart).toDouble() / SLICES
      List(SLICES) { i ->
        val from = Math.round(dayStart + i * step)
        val to = minOf(Math.round(dayStart + (i + 1) * step), end)
        if (to <= from) 0L
        else UsageSummary.aggregate(events, from, to, packages).sumOf { it.foregroundMs }
      }
    }
    return DailyUsageResult(apps.sumOf { it.foregroundMs }, apps, hours)
  }

  /**
   * Consulta o Android e soma. Sem "Acesso ao uso" ou com erro devolve null
   * (o JS trata como "sem dado", nunca como zero).
   */
  fun query(context: Context, dayStart: Long, dayEnd: Long, withHours: Boolean): DailyUsageResult? {
    if (dayEnd <= dayStart || !Permissions.hasUsageAccess(context)) return null
    val now = System.currentTimeMillis()
    val queryEnd = minOf(dayEnd, now)
    val launchable = try {
      InstalledApps.launchableLabels(context)
    } catch (e: Exception) {
      return null
    }
    if (queryEnd <= dayStart) return compute(emptyList(), dayStart, dayEnd, now, launchable, withHours)
    val usm = context.applicationContext
      .getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
    val raw = try {
      usm.queryEvents(dayStart, queryEnd)
    } catch (e: Exception) {
      return null
    } ?: return null

    val list = ArrayList<UsageEventLite>()
    val event = UsageEvents.Event()
    while (raw.hasNextEvent()) {
      raw.getNextEvent(event)
      list.add(UsageEventLite(event.packageName, event.eventType, event.timeStamp))
    }
    list.sortBy { it.timeStamp }
    return compute(list, dayStart, dayEnd, now, launchable, withHours)
  }
}
