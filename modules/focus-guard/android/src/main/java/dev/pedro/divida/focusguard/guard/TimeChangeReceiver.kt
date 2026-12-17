package dev.pedro.divida.focusguard.guard

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.SystemClock
import dev.pedro.divida.focusguard.service.FocusGuardService
import org.json.JSONObject
import java.util.TimeZone

/**
 * Registra quando a hora ou o fuso do aparelho mudam (PROJETO.md 4.3). Sem
 * servidor a hora pode ser mexida; aqui não se impede nada, só se registra
 * time_changed com o relógio de parede e o monotônico (elapsedRealtime), pra o
 * JS comparar e tratar como possível trapaça.
 *
 * TIME_SET e TIMEZONE_CHANGED estão na lista de broadcasts implícitos que ainda
 * chegam a receivers declarados no manifesto.
 */
class TimeChangeReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val kind = when (intent.action) {
      Intent.ACTION_TIME_CHANGED -> "time"
      Intent.ACTION_TIMEZONE_CHANGED -> "timezone"
      else -> return
    }
    GuardEventLog.record(
      context,
      "time_changed",
      JSONObject()
        .put("kind", kind)
        .put("wall", System.currentTimeMillis())
        .put("elapsed", SystemClock.elapsedRealtime())
        .put("timezone", TimeZone.getDefault().id)
        .toString(),
    )
    // A entrada da timeline que vale pode ter mudado: checa já.
    FocusGuardService.poke()
  }
}
