package dev.pedro.divida.focusguard.guard

import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context

/** Evento de uso reduzido ao que a soma precisa (testável na JVM, sem Android). */
data class UsageEventLite(val packageName: String?, val type: Int, val timeStamp: Long)

/** Tempo na frente e quantas vezes o app foi aberto, num intervalo. */
data class PackageUsage(val packageName: String, val foregroundMs: Long, val opens: Int)

/**
 * Tempo de tela por app num intervalo, a partir dos eventos do UsageStatsManager
 * (exige "Acesso ao uso"). Usa os eventos em vez das estatísticas agregadas
 * porque os baldes diários do Android não respeitam o intervalo pedido.
 *
 * Modelo: um app na frente por vez. Abrir outro app, pausar o app da frente,
 * desligar a tela ou desligar o aparelho encerram o trecho. Trocar de tela
 * dentro do mesmo app (pausa e volta) não conta como nova abertura.
 */
object UsageSummary {
  // Mesmos valores das constantes de UsageEvents.Event (fixos desde a API 21/29).
  const val RESUMED = 1 // ACTIVITY_RESUMED / MOVE_TO_FOREGROUND
  const val PAUSED = 2 // ACTIVITY_PAUSED / MOVE_TO_BACKGROUND
  const val SCREEN_NON_INTERACTIVE = 16
  const val ACTIVITY_STOPPED = 23
  const val DEVICE_SHUTDOWN = 26

  /** Pausa e volta no mesmo app em menos que isso não conta como nova abertura. */
  const val REOPEN_GAP_MS = 2_000L

  /**
   * Soma pura. [events] em ordem de tempo; [begin] e [end] limitam os trechos.
   * Devolve uma entrada por pacote de [packages] (zero quando não houve uso).
   */
  fun aggregate(
    events: List<UsageEventLite>,
    begin: Long,
    end: Long,
    packages: Collection<String>,
  ): List<PackageUsage> {
    val wanted = packages.toSet()
    val time = HashMap<String, Long>()
    val opens = HashMap<String, Int>()
    var current: String? = null
    var since = begin
    // Último app que saiu da frente e quando, pra não contar troca de tela como abertura.
    var lastClosed: String? = null
    var lastClosedAt = Long.MIN_VALUE
    var seenAny = false

    fun close(at: Long) {
      val pkg = current ?: return
      val until = at.coerceIn(begin, end)
      val from = since.coerceIn(begin, end)
      if (pkg in wanted && until > from) time[pkg] = (time[pkg] ?: 0L) + (until - from)
      lastClosed = pkg
      lastClosedAt = at
      current = null
    }

    for (event in events) {
      if (event.timeStamp > end) break
      val pkg = event.packageName
      when (event.type) {
        RESUMED -> {
          if (pkg == null) continue
          if (current != pkg) {
            close(event.timeStamp)
            val sameAppBack = lastClosed == pkg && event.timeStamp - lastClosedAt < REOPEN_GAP_MS
            if (!sameAppBack && pkg in wanted && event.timeStamp >= begin) {
              opens[pkg] = (opens[pkg] ?: 0) + 1
            }
            current = pkg
            since = event.timeStamp
          }
        }
        PAUSED, ACTIVITY_STOPPED -> {
          if (pkg != null && pkg == current) {
            close(event.timeStamp)
          } else if (pkg != null && current == null && !seenAny) {
            // Primeiro evento é a saída de um app: ele já estava na frente no começo do intervalo.
            current = pkg
            since = begin
            close(event.timeStamp)
          }
        }
        SCREEN_NON_INTERACTIVE, DEVICE_SHUTDOWN -> close(event.timeStamp)
      }
      seenAny = true
    }
    close(end)

    return packages.distinct().map { pkg ->
      PackageUsage(pkg, time[pkg] ?: 0L, opens[pkg] ?: 0)
    }
  }

  /**
   * Consulta o Android e soma. Sem permissão ou com erro devolve lista vazia
   * (o JS trata vazio como "sem dado", nunca como zero).
   */
  fun query(context: Context, begin: Long, end: Long, packages: Collection<String>): List<PackageUsage> {
    if (end <= begin || packages.isEmpty() || !Permissions.hasUsageAccess(context)) return emptyList()
    val usm = context.applicationContext
      .getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
    val raw = try {
      usm.queryEvents(begin, end)
    } catch (e: Exception) {
      return emptyList()
    } ?: return emptyList()

    val list = ArrayList<UsageEventLite>()
    val event = UsageEvents.Event()
    while (raw.hasNextEvent()) {
      raw.getNextEvent(event)
      list.add(UsageEventLite(event.packageName, event.eventType, event.timeStamp))
    }
    list.sortBy { it.timeStamp }
    return aggregate(list, begin, end, packages)
  }
}
