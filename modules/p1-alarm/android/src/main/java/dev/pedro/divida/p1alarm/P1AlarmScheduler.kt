package dev.pedro.divida.p1alarm

import android.app.AlarmManager
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build

/** Agenda e cancela os alarmes da P1 no AlarmManager. */
object P1AlarmScheduler {
  const val EXTRA_ID = "p1_id"

  fun canExact(c: Context): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true
    return alarmManager(c).canScheduleExactAlarms()
  }

  fun canFullScreen(c: Context): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE) return true
    return (c.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager)
      .canUseFullScreenIntent()
  }

  fun schedule(c: Context, e: P1AlarmStore.Entry) {
    P1AlarmStore.put(c, e)
    val pi = pending(c, e.id)
    val am = alarmManager(c)
    try {
      if (canExact(c)) {
        // Alarme "de despertador": exato e fora da economia de bateria (Doze).
        val show = PendingIntent.getActivity(
          c, 0, launchIntent(c), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        am.setAlarmClock(AlarmManager.AlarmClockInfo(e.fireAt, show), pi)
        return
      }
    } catch (_: SecurityException) {
      // Permissão revogada entre a checagem e a chamada: cai no inexato.
    }
    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, e.fireAt, pi)
  }

  fun cancel(c: Context, id: String) {
    alarmManager(c).cancel(pending(c, id))
    P1AlarmStore.remove(c, id)
  }

  fun cancelAll(c: Context) {
    P1AlarmStore.ids(c).forEach { alarmManager(c).cancel(pending(c, it)) }
    P1AlarmStore.clear(c)
  }

  /** Depois do boot: devolve ao AlarmManager o que ainda vale. */
  fun restoreAll(c: Context, now: Long) {
    for (e in P1AlarmStore.all(c)) {
      if (P1AlarmLogic.shouldRestore(e.fireAt, now)) {
        schedule(c, e.copy(fireAt = P1AlarmLogic.restoredFireAt(e.fireAt, now)))
      } else {
        P1AlarmStore.remove(c, e.id)
      }
    }
  }

  private fun alarmManager(c: Context) = c.getSystemService(Context.ALARM_SERVICE) as AlarmManager

  private fun pending(c: Context, id: String): PendingIntent {
    val intent = Intent(c, P1AlarmReceiver::class.java)
      .setComponent(ComponentName(c, P1AlarmReceiver::class.java))
      .setData(Uri.parse("p1alarm://$id"))
      .putExtra(EXTRA_ID, id)
    return PendingIntent.getBroadcast(
      c, 0, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )
  }

  private fun launchIntent(c: Context): Intent =
    c.packageManager.getLaunchIntentForPackage(c.packageName) ?: Intent()
}
