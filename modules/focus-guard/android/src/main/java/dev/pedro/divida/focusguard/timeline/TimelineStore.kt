package dev.pedro.divida.focusguard.timeline

import android.content.Context
import dev.pedro.divida.focusguard.guard.GuardEventLog
import dev.pedro.divida.focusguard.guard.GuardFiles
import org.json.JSONObject

/**
 * Lê o snapshot da timeline que o JS grava e diz qual entrada vale agora.
 *
 * - Cache pela data de modificação e tamanho do arquivo: o serviço consulta a
 *   cada ~500 ms e só relê o JSON quando o arquivo mudou (ou após [invalidate]).
 * - Falha aberta: arquivo ausente, inválido ou de schema desconhecido devolve
 *   null (nada bloqueado) e registra timeline_missing / timeline_invalid, mas só
 *   quando o estado muda, pra não inundar o log.
 */
object TimelineStore {
  private enum class State { UNKNOWN, LOADED, MISSING, INVALID }

  private var cached: Timeline? = null
  private var cachedModified = -1L
  private var cachedLength = -1L
  private var forceReload = true
  private var state = State.UNKNOWN

  @Synchronized
  fun currentEntry(context: Context, nowWall: Long = System.currentTimeMillis()): TimelineEntry? {
    val timeline = load(context) ?: return null
    return TimelineParser.pickEntry(timeline.entries, nowWall)
  }

  /** Snapshot inteiro (ou null), útil pra diagnóstico. */
  @Synchronized
  fun current(context: Context): Timeline? = load(context)

  /** Força reler o arquivo na próxima consulta (o JS chama via notifyTimelineChanged). */
  @Synchronized
  fun invalidate() {
    forceReload = true
  }

  private fun load(context: Context): Timeline? {
    val file = GuardFiles.timeline(context)
    if (!file.exists()) {
      cached = null
      cachedModified = -1L
      cachedLength = -1L
      changeState(context, State.MISSING, null)
      return null
    }

    val modified = file.lastModified()
    val length = file.length()
    if (!forceReload && modified == cachedModified && length == cachedLength) {
      return cached
    }
    forceReload = false
    cachedModified = modified
    cachedLength = length

    val text = try {
      file.readText(Charsets.UTF_8)
    } catch (e: Exception) {
      cached = null
      changeState(context, State.INVALID, "erro ao ler: ${e.message}")
      return null
    }

    return when (val result = TimelineParser.parse(text)) {
      is TimelineParser.Result.Ok -> {
        cached = result.timeline
        // timeline_loaded sai a cada snapshot novo lido (não a cada consulta).
        state = State.LOADED
        GuardEventLog.record(
          context,
          "timeline_loaded",
          JSONObject()
            .put("version", result.timeline.version)
            .put("entries", result.timeline.entries.size)
            .toString(),
        )
        result.timeline
      }
      is TimelineParser.Result.Invalid -> {
        cached = null
        changeState(context, State.INVALID, result.reason)
        null
      }
    }
  }

  private fun changeState(context: Context, newState: State, reason: String?) {
    if (state == newState) return
    state = newState
    when (newState) {
      State.MISSING -> GuardEventLog.record(context, "timeline_missing")
      State.INVALID -> GuardEventLog.record(
        context,
        "timeline_invalid",
        JSONObject().put("reason", reason ?: "").toString(),
      )
      else -> Unit
    }
  }
}
