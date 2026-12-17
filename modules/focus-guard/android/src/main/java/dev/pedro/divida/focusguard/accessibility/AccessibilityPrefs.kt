package dev.pedro.divida.focusguard.accessibility

import android.content.Context

// Preferências do serviço de Accessibility, num SharedPreferences próprio.
object AccessibilityPrefs {
  private const val FILE = "focus_guard_accessibility"
  private const val KEY_DIAGNOSTIC = "diagnostic_mode"

  // Modo diagnóstico: registra resumos da tela (`accessibility_seen`) pra calibrar
  // os detectores. Ligado por padrão durante o spike 2B; desligar quando as
  // heurísticas estiverem calibradas.
  private const val DIAGNOSTIC_DEFAULT = true

  fun isDiagnosticEnabled(context: Context): Boolean =
    context.getSharedPreferences(FILE, Context.MODE_PRIVATE)
      .getBoolean(KEY_DIAGNOSTIC, DIAGNOSTIC_DEFAULT)

  fun setDiagnosticEnabled(context: Context, enabled: Boolean) {
    context.getSharedPreferences(FILE, Context.MODE_PRIVATE)
      .edit().putBoolean(KEY_DIAGNOSTIC, enabled).apply()
  }
}
