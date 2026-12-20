package dev.pedro.divida.p1alarm

import android.content.Context
import org.json.JSONObject

/** Alarmes agendados, guardados pra reagendar depois do boot. Só o Kotlin lê. */
object P1AlarmStore {
  data class Entry(val id: String, val taskId: String, val title: String, val fireAt: Long)

  private const val FILE = "p1_alarm_store"

  private fun prefs(c: Context) = c.getSharedPreferences(FILE, Context.MODE_PRIVATE)

  fun put(c: Context, e: Entry) {
    val json = JSONObject().put("taskId", e.taskId).put("title", e.title).put("fireAt", e.fireAt)
    prefs(c).edit().putString(e.id, json.toString()).apply()
  }

  fun remove(c: Context, id: String) = prefs(c).edit().remove(id).apply()

  fun clear(c: Context) = prefs(c).edit().clear().apply()

  fun get(c: Context, id: String): Entry? = prefs(c).getString(id, null)?.let { parse(id, it) }

  fun all(c: Context): List<Entry> =
    prefs(c).all.mapNotNull { (id, raw) -> (raw as? String)?.let { parse(id, it) } }

  fun ids(c: Context): Set<String> = prefs(c).all.keys

  fun parse(id: String, raw: String): Entry? = try {
    val j = JSONObject(raw)
    Entry(id, j.getString("taskId"), j.getString("title"), j.getLong("fireAt"))
  } catch (_: Exception) {
    null // Registro estragado: ignora, o JS reagenda na próxima abertura.
  }
}
