package dev.pedro.divida.focusguard.health

/**
 * Quanto tempo a tela ficou ligada (interativa) dentro de uma janela, a partir
 * dos eventos SCREEN_INTERACTIVE / SCREEN_NON_INTERACTIVE do UsageStats.
 * Serve pra não cobrar ausência de quem nem estava usando o celular (ex.: o
 * Samsung matou o serviço de madrugada com a tela apagada). Lógica pura.
 */
object ScreenTime {
  /** Um evento de tela: [interactive] true = ligou, false = desligou. */
  data class Event(val at: Long, val interactive: Boolean)

  /**
   * Soma o tempo com tela ligada em [from, to]. [events] pode trazer eventos de
   * antes de [from] (o último deles diz o estado no início). Sem nenhum evento
   * até [to], o estado é desconhecido e devolve null.
   */
  fun interactiveMs(events: List<Event>, from: Long, to: Long): Long? {
    if (to <= from) return 0L
    val sorted = events.filter { it.at <= to }.sortedBy { it.at }
    if (sorted.isEmpty()) return null

    val before = sorted.lastOrNull { it.at <= from }
    // Sem evento antes da janela: o primeiro dentro dela diz o estado anterior
    // (se ele "desligou", a tela estava ligada desde o início).
    var on = before?.interactive ?: !sorted.first().interactive
    var cursor = from
    var total = 0L
    for (event in sorted) {
      if (event.at <= from) continue
      if (on) total += event.at - cursor
      cursor = event.at
      on = event.interactive
    }
    if (on) total += to - cursor
    return total
  }
}
