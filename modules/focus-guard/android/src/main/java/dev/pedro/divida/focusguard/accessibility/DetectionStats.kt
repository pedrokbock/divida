package dev.pedro.divida.focusguard.accessibility

import org.json.JSONArray
import org.json.JSONObject

// Contadores agregados da detecção, pro evento `accessibility_stats`. Kotlin puro.
//
// Em vez de um evento por tela (inundaria o GuardEventLog), o serviço soma por
// janela de tempo (1 h) e por alvo, e grava UM evento quando a janela vira ou
// quando o serviço é desligado. Janela sem nenhuma avaliação nem erro não gera evento.
//
// Contadores por alvo (`instagram_reels`, `youtube_shorts`):
// - evaluated: telas lidas e passadas pelo detector (candidatas avaliadas);
// - detected: o detector disse "é Reels/Shorts" (com ou sem bloqueio ativo);
// - blocked: bloqueio aplicado de fato (voltar + tela de bloqueio);
// - ambiguous: indício sem decisão (ex.: aba Shorts selecionada sem id de player).
//   Muitas ambíguas e poucas detectadas = o app provavelmente mudou;
// - ambiguousSample: sinais da última ambígua (só ids e rótulos de UI).
// E, na janela toda, `errors`: exceções na avaliação.
//
// Não é thread-safe: o serviço só chama da thread principal.
class DetectionStats(private val windowMs: Long = HOUR_MS) {
  data class Counts(
    val evaluated: Int = 0,
    val detected: Int = 0,
    val blocked: Int = 0,
    val ambiguous: Int = 0,
    val ambiguousSample: List<String> = emptyList(),
  )

  data class Window(val start: Long, val end: Long, val targets: Map<String, Counts>, val errors: Int) {
    fun toJson(): JSONObject {
      val t = JSONObject()
      for ((target, c) in targets.toSortedMap()) {
        t.put(
          target,
          JSONObject()
            .put("evaluated", c.evaluated)
            .put("detected", c.detected)
            .put("blocked", c.blocked)
            .put("ambiguous", c.ambiguous)
            .put("ambiguousSample", JSONArray(c.ambiguousSample))
        )
      }
      return JSONObject().put("from", start).put("to", end).put("errors", errors).put("targets", t)
    }
  }

  private var windowStart: Long? = null
  private val counts = LinkedHashMap<String, Counts>()
  private var errors = 0

  // Cada função devolve a janela anterior fechada quando `now` já caiu noutra
  // (o chamador grava o evento), ou null.

  fun recordEvaluation(now: Long, target: String, detection: Detection): Window? {
    val closed = roll(now)
    update(target) {
      it.copy(
        evaluated = it.evaluated + 1,
        detected = it.detected + if (detection.detected) 1 else 0,
        ambiguous = it.ambiguous + if (detection.ambiguous) 1 else 0,
        ambiguousSample = if (detection.ambiguous) detection.signals.take(MAX_SAMPLE) else it.ambiguousSample,
      )
    }
    return closed
  }

  fun recordBlock(now: Long, target: String): Window? {
    val closed = roll(now)
    update(target) { it.copy(blocked = it.blocked + 1) }
    return closed
  }

  fun recordError(now: Long): Window? {
    val closed = roll(now)
    errors++
    return closed
  }

  // Fecha a janela atual na hora (serviço sendo desligado). Null se vazia.
  fun flush(): Window? {
    val start = windowStart ?: return null
    val w = snapshot(start)
    reset(null)
    return w
  }

  private fun roll(now: Long): Window? {
    val bucket = now - Math.floorMod(now, windowMs)
    val current = windowStart
    if (current == bucket) return null
    // Janela nova (inclusive se o relógio voltou): fecha a anterior.
    val closed = current?.let { snapshot(it) }
    reset(bucket)
    return closed
  }

  private fun snapshot(start: Long): Window? {
    if (counts.isEmpty() && errors == 0) return null
    return Window(start, start + windowMs, LinkedHashMap(counts), errors)
  }

  private fun reset(start: Long?) {
    windowStart = start
    counts.clear()
    errors = 0
  }

  private inline fun update(target: String, f: (Counts) -> Counts) {
    counts[target] = f(counts[target] ?: Counts())
  }

  companion object {
    const val HOUR_MS = 3_600_000L
    private const val MAX_SAMPLE = 5
  }
}
