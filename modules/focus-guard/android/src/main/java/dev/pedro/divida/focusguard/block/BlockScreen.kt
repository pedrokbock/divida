// STUB do agente 6: substituir pela versão do agente 5 no merge.
package dev.pedro.divida.focusguard.block

import android.content.Context
import android.util.Log
import dev.pedro.divida.focusguard.timeline.OverdueTask

// Versão mínima só pra compilar: não abre tela nenhuma, só registra no logcat.
object BlockScreen {
  @Suppress("UNUSED_PARAMETER")
  fun show(context: Context, reason: String, overdue: List<OverdueTask>) {
    Log.d("BlockScreen", "show reason=$reason overdue=${overdue.size}")
  }
}
