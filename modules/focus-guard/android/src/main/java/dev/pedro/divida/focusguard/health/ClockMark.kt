package dev.pedro.divida.focusguard.health

import org.json.JSONObject

/**
 * Um instante anotado com os dois relógios do Android: o de parede (pode ser
 * mexido pelo usuário) e o monotônico desde o boot (elapsedRealtime, não pode).
 * [boot] é o contador de boots do sistema (Settings.Global.BOOT_COUNT), ou -1
 * se o aparelho não informar. Lógica pura: nada de Android aqui.
 */
data class ClockMark(val wall: Long, val elapsed: Long, val boot: Int) {
  fun toJson(): JSONObject = JSONObject().put("wall", wall).put("elapsed", elapsed).put("boot", boot)

  companion object {
    /** Lê o formato de [toJson]; devolve null se faltar campo ou o texto estiver corrompido. */
    fun fromJson(json: JSONObject?): ClockMark? {
      if (json == null) return null
      return try {
        ClockMark(json.getLong("wall"), json.getLong("elapsed"), json.optInt("boot", -1))
      } catch (e: Exception) {
        null
      }
    }

    fun parse(text: String?): ClockMark? {
      if (text.isNullOrBlank()) return null
      return try {
        fromJson(JSONObject(text))
      } catch (e: Exception) {
        null
      }
    }
  }
}

/**
 * Janela em que o bloqueio ficou desligado, medida pelo relógio monotônico.
 * [from] é o início em relógio de parede (pra mostrar e cruzar com o contrato),
 * [offMs] a duração e [rebooted] diz se houve reinício no meio.
 */
data class OffWindow(val from: Long, val offMs: Long, val rebooted: Boolean)

object OffWindows {
  /**
   * Duração de [since] até [now] sem confiar no relógio de parede:
   * - mesmo boot: diferença do elapsedRealtime (mudar a hora não encurta nem alonga);
   * - houve reinício: conta só desde o boot atual. O tempo com o celular desligado
   *   não é ausência do bloqueio (ninguém vê vídeo com o celular desligado).
   */
  fun compute(since: ClockMark, now: ClockMark): OffWindow {
    val sameBoot = if (since.boot >= 0 && now.boot >= 0) {
      since.boot == now.boot && now.elapsed >= since.elapsed
    } else {
      now.elapsed >= since.elapsed
    }
    if (sameBoot) return OffWindow(since.wall, now.elapsed - since.elapsed, rebooted = false)
    val elapsed = now.elapsed.coerceAtLeast(0L)
    return OffWindow(now.wall - elapsed, elapsed, rebooted = true)
  }
}
