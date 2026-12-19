package dev.pedro.divida.focusguard.guard

import android.content.Context

/**
 * Estado pequeno do serviço que precisa sobreviver à morte do processo:
 * se o usuário quer o serviço ligado (o boot e o WorkManager usam isso pra
 * religá-lo). O batimento do serviço fica em health/HeartbeatStore.
 */
object GuardPrefs {
  private const val FILE = "focus_guard"
  private const val KEY_ENABLED = "service_enabled"

  private fun prefs(context: Context) =
    context.applicationContext.getSharedPreferences(FILE, Context.MODE_PRIVATE)

  fun isServiceEnabled(context: Context): Boolean = prefs(context).getBoolean(KEY_ENABLED, false)

  fun setServiceEnabled(context: Context, enabled: Boolean) {
    prefs(context).edit().putBoolean(KEY_ENABLED, enabled).apply()
  }
}
