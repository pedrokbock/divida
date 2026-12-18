package dev.pedro.divida.focusguard.friction

import android.content.Context

/**
 * Memória do "segui pelo atrito": por pacote, quando o usuário apertou "Seguir".
 * Fica em SharedPreferences pra sobreviver à morte do processo (senão o serviço
 * religado perguntaria de novo logo depois). Quanto tempo a liberação vale é
 * decidido em [FrictionPolicy.isReleased] com o graceMs do snapshot.
 */
object FrictionPrefs {
  private const val FILE = "focus_guard_friction"

  private fun prefs(context: Context) =
    context.applicationContext.getSharedPreferences(FILE, Context.MODE_PRIVATE)

  /** Epoch ms em que o usuário seguiu por [packageName], ou null se nunca. */
  fun releasedAt(context: Context, packageName: String): Long? {
    val value = prefs(context).getLong(packageName, -1L)
    return if (value < 0L) null else value
  }

  fun release(context: Context, packageName: String, wall: Long) {
    prefs(context).edit().putLong(packageName, wall).apply()
  }
}
