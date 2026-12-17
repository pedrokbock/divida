package dev.pedro.divida.focusguard.guard

import android.content.Context
import android.util.Log
import org.json.JSONObject
import java.io.File

/** Um evento de guarda (tipos em NativeGuardEvent, FocusGuard.types.ts). */
data class GuardEvent(
  val type: String,
  /** Epoch ms (relógio de parede). */
  val at: Long,
  /** JSON extra, ex.: {"package":"com.zhiliaoapp.musically"}. */
  val meta: String?,
)

/**
 * Log nativo de eventos de guarda: serviço iniciado ou morto, permissão faltando,
 * bloqueio aplicado, hora alterada. O serviço roda mesmo com o JS fechado, então
 * os eventos vão para um arquivo (<filesDir>/guard/events.jsonl, uma linha JSON
 * por evento) e o JS os busca com drainGuardEvents() quando abrir.
 *
 * Thread-safe dentro do processo (um lock só). Tem teto de tamanho: passando de
 * [MAX_BYTES], descarta a metade mais antiga. Cada evento também sai no Logcat
 * com a tag "DividaGuard", pra acompanhar o teste pelo adb.
 */
object GuardEventLog {
  const val LOG_TAG = "DividaGuard"
  private const val MAX_BYTES = 256 * 1024L
  private val lock = Any()

  fun record(context: Context, type: String, metaJson: String? = null) {
    val event = GuardEvent(type, System.currentTimeMillis(), metaJson)
    Log.i(LOG_TAG, "$type ${metaJson ?: ""}")
    val line = toJson(event).toString() + "\n"
    synchronized(lock) {
      try {
        val file = GuardFiles.events(context)
        file.appendText(line, Charsets.UTF_8)
        if (file.length() > MAX_BYTES) trim(file)
      } catch (e: Exception) {
        // Log é auxiliar: falhar aqui nunca pode derrubar o serviço.
        Log.w(LOG_TAG, "falha ao gravar evento", e)
      }
    }
  }

  /** Devolve todos os eventos guardados e apaga o arquivo. */
  fun drain(context: Context): List<GuardEvent> {
    synchronized(lock) {
      val file = GuardFiles.events(context)
      if (!file.exists()) return emptyList()
      val lines = try {
        file.readLines(Charsets.UTF_8)
      } catch (e: Exception) {
        Log.w(LOG_TAG, "falha ao ler eventos", e)
        return emptyList()
      }
      file.delete()
      return lines.mapNotNull { parseLine(it) }
    }
  }

  /** Mantém só a metade mais nova das linhas. */
  private fun trim(file: File) {
    val lines = file.readLines(Charsets.UTF_8)
    val keep = lines.drop(lines.size / 2)
    val tmp = File(file.parentFile, file.name + ".tmp")
    tmp.writeText(keep.joinToString(separator = "\n", postfix = "\n"), Charsets.UTF_8)
    if (!tmp.renameTo(file)) {
      file.delete()
      tmp.renameTo(file)
    }
  }

  private fun toJson(event: GuardEvent): JSONObject {
    val json = JSONObject().put("type", event.type).put("at", event.at)
    if (event.meta != null) json.put("meta", event.meta)
    return json
  }

  private fun parseLine(line: String): GuardEvent? {
    if (line.isBlank()) return null
    return try {
      val json = JSONObject(line)
      GuardEvent(
        type = json.getString("type"),
        at = json.getLong("at"),
        meta = if (json.has("meta")) json.getString("meta") else null,
      )
    } catch (e: Exception) {
      null // linha corrompida (ex.: gravação interrompida): ignora
    }
  }
}
