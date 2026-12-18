package dev.pedro.divida.focusguard.timeline

import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject

/**
 * Parte pura da leitura da timeline: transforma o texto do arquivo em [Timeline]
 * e escolhe a entrada que vale agora. Não toca em Context nem em arquivo, pra
 * poder ser testada na JVM sem Android (ver TimelineParserTest).
 */
object TimelineParser {
  const val SUPPORTED_SCHEMA_VERSION = 1

  /** Resultado do parse. Qualquer coisa diferente de [Ok] significa falha aberta. */
  sealed class Result {
    data class Ok(val timeline: Timeline) : Result()
    data class Invalid(val reason: String) : Result()
  }

  fun parse(text: String): Result {
    return try {
      val root = JSONObject(text)
      if (!root.has("schemaVersion")) return Result.Invalid("sem schemaVersion")
      val schema = root.getInt("schemaVersion")
      if (schema != SUPPORTED_SCHEMA_VERSION) {
        return Result.Invalid("schemaVersion $schema desconhecido")
      }
      val entriesJson = root.optJSONArray("entries") ?: return Result.Invalid("sem entries")
      val entries = ArrayList<TimelineEntry>(entriesJson.length())
      for (i in 0 until entriesJson.length()) {
        entries.add(parseEntry(entriesJson.getJSONObject(i)))
      }
      // O JS já manda ordenado; ordenar de novo é barato e evita depender disso.
      entries.sortBy { it.at }
      Result.Ok(
        Timeline(
          version = root.optLong("version", 0L),
          generatedAtWall = root.optLong("generatedAtWall", 0L),
          entries = entries,
          friction = parseFriction(root.optJSONObject("friction")),
        )
      )
    } catch (e: JSONException) {
      Result.Invalid(e.message ?: "JSON inválido")
    }
  }

  /** Última entrada com `at <= now`, ou null se nenhuma já começou. */
  fun pickEntry(entries: List<TimelineEntry>, now: Long): TimelineEntry? {
    var chosen: TimelineEntry? = null
    for (entry in entries) {
      if (entry.at <= now) chosen = entry else break
    }
    return chosen
  }

  private fun parseEntry(json: JSONObject): TimelineEntry {
    if (!json.has("at")) throw JSONException("entrada sem at")
    return TimelineEntry(
      at = json.getLong("at"),
      blockedPackages = stringList(json.optJSONArray("blockedPackages")),
      blockedContent = stringList(json.optJSONArray("blockedContent")),
      overdue = overdueList(json.optJSONArray("overdue")),
      watchedPackages = stringList(json.optJSONArray("watchedPackages")),
    )
  }

  /**
   * `friction` é opcional e nunca invalida o snapshot: ausente, de tipo errado
   * ou fora dos limites, vale o padrão daquele campo.
   */
  private fun parseFriction(json: JSONObject?): FrictionConfig {
    if (json == null) return FrictionConfig()
    return FrictionConfig(
      delayMs = boundedLong(json, "delayMs", FrictionConfig.MAX_DELAY_MS, FrictionConfig.DEFAULT_DELAY_MS),
      graceMs = boundedLong(json, "graceMs", FrictionConfig.MAX_GRACE_MS, FrictionConfig.DEFAULT_GRACE_MS),
    )
  }

  private fun boundedLong(json: JSONObject, key: String, max: Long, default: Long): Long {
    val value = json.opt(key) as? Number ?: return default
    val long = value.toLong()
    return if (long in 0..max) long else default
  }

  private fun stringList(array: JSONArray?): List<String> {
    if (array == null) return emptyList()
    return List(array.length()) { array.getString(it) }
  }

  private fun overdueList(array: JSONArray?): List<OverdueTask> {
    if (array == null) return emptyList()
    return List(array.length()) {
      val item = array.getJSONObject(it)
      OverdueTask(
        id = item.getString("id"),
        title = item.getString("title"),
        dueAt = item.getLong("dueAt"),
      )
    }
  }
}
