package dev.pedro.divida.focusguard.guard

import android.content.Context

/**
 * Estado pequeno do serviço que precisa sobreviver à morte do processo:
 * se o usuário quer o serviço ligado (o boot e o WorkManager usam isso pra
 * religá-lo) e a última "batida" do serviço (pra medir quanto tempo ele ficou
 * morto quando o Android o mata).
 */
object GuardPrefs {
  private const val FILE = "focus_guard"
  private const val KEY_ENABLED = "service_enabled"
  private const val KEY_HEARTBEAT = "last_heartbeat"

  private fun prefs(context: Context) =
    context.applicationContext.getSharedPreferences(FILE, Context.MODE_PRIVATE)

  fun isServiceEnabled(context: Context): Boolean = prefs(context).getBoolean(KEY_ENABLED, false)

  fun setServiceEnabled(context: Context, enabled: Boolean) {
    prefs(context).edit().putBoolean(KEY_ENABLED, enabled).apply()
  }

  /** Epoch ms da última batida, ou 0 se o serviço parou de forma limpa. */
  fun lastHeartbeat(context: Context): Long = prefs(context).getLong(KEY_HEARTBEAT, 0L)

  fun setHeartbeat(context: Context, wall: Long) {
    prefs(context).edit().putLong(KEY_HEARTBEAT, wall).apply()
  }
}
