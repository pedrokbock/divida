package dev.pedro.divida.focusguard.block

import android.content.Context
import android.content.Intent
import dev.pedro.divida.focusguard.guard.GuardEventLog
import dev.pedro.divida.focusguard.guard.Permissions
import dev.pedro.divida.focusguard.timeline.OverdueTask
import org.json.JSONObject

/**
 * Porta de entrada da tela de bloqueio. Usada pelo serviço (apps inteiros) e
 * pelo serviço de Accessibility (Reels e Shorts).
 *
 * Atenção: no Android 10+ um app em segundo plano só pode abrir Activity se
 * tiver uma exceção; a nossa é a permissão "Sobrepor a outros apps"
 * (SYSTEM_ALERT_WINDOW). Sem ela o startActivity é ignorado em silêncio pelo
 * sistema, então registramos permission_missing (uma vez por ausência).
 * O serviço de Accessibility tem exceção própria e abre mesmo sem overlay.
 */
object BlockScreen {
  @Volatile private var overlayMissingLogged = false

  /** [reason]: "app", "instagram_reels", "youtube_shorts"... */
  fun show(context: Context, reason: String, overdue: List<OverdueTask>) {
    if (!Permissions.hasOverlay(context)) {
      if (!overlayMissingLogged) {
        overlayMissingLogged = true
        GuardEventLog.record(
          context,
          "permission_missing",
          JSONObject().put("permission", "overlay").put("while", "block_screen").toString(),
        )
      }
    } else {
      overlayMissingLogged = false
    }

    val intent = Intent(context, BlockActivity::class.java)
      .addFlags(
        Intent.FLAG_ACTIVITY_NEW_TASK or
          Intent.FLAG_ACTIVITY_CLEAR_TOP or
          Intent.FLAG_ACTIVITY_SINGLE_TOP or
          Intent.FLAG_ACTIVITY_NO_ANIMATION
      )
      .putExtra(BlockActivity.EXTRA_REASON, reason)
      .putStringArrayListExtra(BlockActivity.EXTRA_TITLES, ArrayList(overdue.map { it.title }))
    try {
      context.startActivity(intent)
    } catch (e: Exception) {
      GuardEventLog.record(
        context,
        "permission_missing",
        JSONObject().put("permission", "overlay").put("error", e.javaClass.simpleName).toString(),
      )
    }
  }
}
