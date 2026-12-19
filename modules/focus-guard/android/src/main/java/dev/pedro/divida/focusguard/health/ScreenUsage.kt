package dev.pedro.divida.focusguard.health

import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.os.Build
import dev.pedro.divida.focusguard.guard.Permissions

/**
 * Tempo de tela ligada numa janela, pelos eventos do UsageStats (Android 9+).
 * Devolve null quando não dá pra saber (sem "Acesso ao uso", Android antigo ou
 * nenhum evento de tela): aí quem usa conta a janela inteira.
 */
object ScreenUsage {
  /** Olha um dia antes do início pra descobrir se a tela já estava ligada. */
  private const val LOOKBACK_MS = 24 * 60 * 60 * 1000L

  fun interactiveMs(context: Context, from: Long, to: Long): Long? {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) return null
    if (to <= from) return 0L
    if (!Permissions.hasUsageAccess(context)) return null
    return try {
      val usm = context.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
      val result = usm.queryEvents(from - LOOKBACK_MS, to)
      val events = mutableListOf<ScreenTime.Event>()
      val event = UsageEvents.Event()
      while (result.hasNextEvent()) {
        result.getNextEvent(event)
        when (event.eventType) {
          UsageEvents.Event.SCREEN_INTERACTIVE -> events += ScreenTime.Event(event.timeStamp, true)
          UsageEvents.Event.SCREEN_NON_INTERACTIVE -> events += ScreenTime.Event(event.timeStamp, false)
        }
      }
      ScreenTime.interactiveMs(events, from, to)
    } catch (e: Exception) {
      null
    }
  }
}
