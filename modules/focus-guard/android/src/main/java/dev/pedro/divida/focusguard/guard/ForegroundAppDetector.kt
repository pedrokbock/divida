package dev.pedro.divida.focusguard.guard

import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context

/**
 * Descobre qual app está na frente lendo os eventos do UsageStatsManager
 * (exige "Acesso ao uso"). O Android não tem uma chamada "qual app está aberto";
 * o jeito é olhar o último evento de Activity que foi pra frente.
 *
 * O serviço usa uma instância e consulta de forma incremental: cada chamada lê
 * só os eventos desde a anterior e lembra o último pacote visto, então um app
 * aberto há muito tempo continua sendo reconhecido sem reler horas de eventos.
 */
class ForegroundAppDetector(context: Context) {
  private val usm = context.applicationContext
    .getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
  private var lastQueryEnd = 0L
  private var lastPackage: String? = null

  /** Pacote na frente agora, ou null se não há permissão ou nenhum evento. */
  fun current(now: Long = System.currentTimeMillis()): String? {
    // Primeira consulta (ou relógio voltou): olha a última hora.
    val begin = if (lastQueryEnd == 0L || lastQueryEnd > now) now - FIRST_WINDOW_MS
    else lastQueryEnd - OVERLAP_MS
    val found = lastResumed(usm, begin, now)
    lastQueryEnd = now
    if (found != null) lastPackage = found
    return lastPackage
  }

  /** Esquece o estado (ex.: depois da tela desligar por muito tempo). */
  fun reset() {
    lastQueryEnd = 0L
    lastPackage = null
  }

  companion object {
    private const val FIRST_WINDOW_MS = 60 * 60 * 1000L
    // Pequena sobreposição entre consultas: eventos chegam com atraso de alguns ms.
    private const val OVERLAP_MS = 2_000L

    /** Consulta avulsa (usada pelo getForegroundApp do JS). */
    fun queryOnce(context: Context, now: Long = System.currentTimeMillis()): String? {
      val usm = context.applicationContext
        .getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
      return lastResumed(usm, now - FIRST_WINDOW_MS, now)
    }

    @Suppress("DEPRECATION")
    private fun lastResumed(usm: UsageStatsManager, begin: Long, end: Long): String? {
      val events = try {
        usm.queryEvents(begin, end)
      } catch (e: Exception) {
        return null
      } ?: return null
      val event = UsageEvents.Event()
      var pkg: String? = null
      var pkgTime = Long.MIN_VALUE
      while (events.hasNextEvent()) {
        events.getNextEvent(event)
        // ACTIVITY_RESUMED (API 29+) tem o mesmo valor (1) do antigo MOVE_TO_FOREGROUND.
        val type = event.eventType
        if ((type == UsageEvents.Event.ACTIVITY_RESUMED || type == UsageEvents.Event.MOVE_TO_FOREGROUND) &&
          event.timeStamp >= pkgTime
        ) {
          pkg = event.packageName
          pkgTime = event.timeStamp
        }
      }
      return pkg
    }
  }
}
