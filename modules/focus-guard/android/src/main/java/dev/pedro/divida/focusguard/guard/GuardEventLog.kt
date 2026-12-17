// STUB do agente 6: substituir pela versão do agente 5 no merge.
package dev.pedro.divida.focusguard.guard

import android.content.Context
import android.util.Log

// Versão mínima só pra compilar: joga o evento no logcat.
object GuardEventLog {
  @Suppress("UNUSED_PARAMETER")
  fun record(context: Context, type: String, metaJson: String? = null) {
    Log.d("GuardEventLog", "$type ${metaJson ?: ""}")
  }
}
