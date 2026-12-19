package dev.pedro.divida.focusguard.service

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import dev.pedro.divida.focusguard.guard.GuardEventLog
import dev.pedro.divida.focusguard.guard.GuardPrefs
import org.json.JSONObject

/**
 * Religa o serviço depois que o celular liga (BOOT_COMPLETED) ou que o app é
 * atualizado (MY_PACKAGE_REPLACED), se o usuário o deixou ligado.
 *
 * O Android 15 proíbe iniciar alguns tipos de serviço em primeiro plano a partir
 * do BOOT_COMPLETED (dataSync, camera, mediaPlayback...), mas specialUse não
 * está na lista. Se mesmo assim o sistema recusar, o start registra o erro.
 */
class BootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val action = intent.action ?: return
    if (action != Intent.ACTION_BOOT_COMPLETED && action != Intent.ACTION_MY_PACKAGE_REPLACED) return
    if (!GuardPrefs.isServiceEnabled(context)) return

    val source = if (action == Intent.ACTION_BOOT_COMPLETED) "boot" else "package_replaced"
    GuardEventLog.record(context, "service_restarted_boot", JSONObject().put("source", source).toString())
    FocusGuardService.start(context, source)
  }
}
