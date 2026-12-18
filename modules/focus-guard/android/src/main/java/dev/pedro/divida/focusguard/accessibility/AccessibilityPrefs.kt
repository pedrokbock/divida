package dev.pedro.divida.focusguard.accessibility

import android.content.Context

// Preferências do serviço de Accessibility, num SharedPreferences próprio.
object AccessibilityPrefs {
  private const val FILE = "focus_guard_accessibility"
  private const val KEY_DIAGNOSTIC = "diagnostic_mode"
  private const val KEY_CAPTURE_UNTIL = "capture_until"

  // Modo diagnóstico: registra resumos da tela (`accessibility_seen`) pra calibrar
  // os detectores. Ligado por padrão durante o spike 2B; desligar quando as
  // heurísticas estiverem calibradas.
  private const val DIAGNOSTIC_DEFAULT = true

  // Janela máxima de captura (o JS pede em segundos; acima disso, corta).
  const val MAX_CAPTURE_WINDOW_MS = 10 * 60_000L

  private fun prefs(context: Context) = context.getSharedPreferences(FILE, Context.MODE_PRIVATE)

  fun isDiagnosticEnabled(context: Context): Boolean =
    prefs(context).getBoolean(KEY_DIAGNOSTIC, DIAGNOSTIC_DEFAULT)

  fun setDiagnosticEnabled(context: Context, enabled: Boolean) {
    val edit = prefs(context).edit().putBoolean(KEY_DIAGNOSTIC, enabled)
    // Desligar o diagnóstico desarma a captura.
    if (!enabled) edit.remove(KEY_CAPTURE_UNTIL)
    edit.apply()
  }

  // Captura armada: enquanto `now < capture_until` (relógio de parede) e o
  // diagnóstico estiver ligado, o serviço salva cada tela diferente do Instagram e
  // do YouTube em filesDir/guard/a11y-capturas/ (docs/manutencao-accessibility.md).
  // Devolve até quando ficou armada, ou null se o diagnóstico está desligado.
  fun armCapture(context: Context, now: Long, durationMs: Long): Long? {
    if (!isDiagnosticEnabled(context)) return null
    val until = now + durationMs.coerceIn(0L, MAX_CAPTURE_WINDOW_MS)
    prefs(context).edit().putLong(KEY_CAPTURE_UNTIL, until).apply()
    return until
  }

  fun disarmCapture(context: Context) {
    prefs(context).edit().remove(KEY_CAPTURE_UNTIL).apply()
  }

  // Até quando a captura está armada (0 = desarmada).
  fun captureUntil(context: Context): Long = prefs(context).getLong(KEY_CAPTURE_UNTIL, 0L)

  fun isCaptureArmed(context: Context, now: Long): Boolean =
    isDiagnosticEnabled(context) && now < captureUntil(context)
}
