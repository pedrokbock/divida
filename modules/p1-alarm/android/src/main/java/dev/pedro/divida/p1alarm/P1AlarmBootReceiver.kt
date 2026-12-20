package dev.pedro.divida.p1alarm

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Reagenda os alarmes da P1 depois do boot ou de atualizar o app. */
class P1AlarmBootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val action = intent.action ?: return
    if (action != Intent.ACTION_BOOT_COMPLETED && action != Intent.ACTION_MY_PACKAGE_REPLACED) return
    P1AlarmScheduler.restoreAll(context, System.currentTimeMillis())
  }
}
