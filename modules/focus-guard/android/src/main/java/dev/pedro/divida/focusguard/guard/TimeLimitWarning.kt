package dev.pedro.divida.focusguard.guard

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import dev.pedro.divida.focusguard.R
import dev.pedro.divida.focusguard.timeline.LimitWarning
import dev.pedro.divida.focusguard.timeline.TimeLimit

/**
 * Aviso antes de o limite de tempo por dia estourar ("faltam 5 min"). Uma notificação
 * por limite por dia, num canal próprio de importância normal (sem som alto). Quem
 * decide quando avisar é [TimeLimitPolicy.dueWarnings]; aqui só se lembra o que já
 * avisou hoje e se posta a notificação. Falha aberta: sem permissão de notificação ou
 * qualquer erro, não avisa e não atrapalha o bloqueio.
 */
object TimeLimitWarning {
  private const val CHANNEL_ID = "focus_guard_limit_warning"
  private const val PREFS = "focus_guard_limit_warning"
  private const val KEY_DAY = "day"
  private const val KEY_IDS = "ids"
  private const val DEEP_LINK = "divida://bloqueio"
  private const val BASE_ID = 4400

  private var cachedDay = -1L
  private var cachedIds: Set<String> = emptySet()

  /** Avisa os limites de [limits] que chegaram perto, com o uso [usage] de [dayStart] em diante. */
  @Synchronized
  fun notifyDue(
    context: Context,
    limits: List<TimeLimit>,
    usage: Map<String, Long>,
    dayStart: Long,
  ) {
    try {
      val warned = warnedToday(context, dayStart)
      val due = TimeLimitPolicy.dueWarnings(limits, usage, warned)
      if (due.isEmpty()) return
      // Marca antes de postar: mesmo se a notificação falhar, não repete a cada 500 ms.
      remember(context, dayStart, warned + due.map { it.id })
      if (!Permissions.hasNotifications(context)) return
      due.forEach { post(context, it) }
    } catch (e: Exception) {
      Log.w(GuardEventLog.LOG_TAG, "falha ao avisar do limite de tempo", e)
    }
  }

  private fun warnedToday(context: Context, dayStart: Long): Set<String> {
    if (dayStart != cachedDay) {
      val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      cachedIds = if (prefs.getLong(KEY_DAY, -1L) == dayStart) {
        prefs.getStringSet(KEY_IDS, emptySet()) ?: emptySet()
      } else {
        emptySet()
      }
      cachedDay = dayStart
    }
    return cachedIds
  }

  private fun remember(context: Context, dayStart: Long, ids: Set<String>) {
    cachedDay = dayStart
    cachedIds = ids
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
      .putLong(KEY_DAY, dayStart)
      .putStringSet(KEY_IDS, ids)
      .apply()
  }

  private fun post(context: Context, warning: LimitWarning) {
    ensureChannel(context)
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse(DEEP_LINK))
      .setPackage(context.packageName)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    val id = BASE_ID + (warning.id.hashCode() and 0xff)
    val content = PendingIntent.getActivity(
      context,
      id,
      intent,
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )
    val text = TimeLimitPolicy.warningText(warning)
    val notification = NotificationCompat.Builder(context, CHANNEL_ID)
      .setSmallIcon(R.drawable.focus_guard_ic_shield)
      .setContentTitle("Limite de tempo quase no fim")
      .setContentText(text)
      .setStyle(NotificationCompat.BigTextStyle().bigText(text))
      .setPriority(NotificationCompat.PRIORITY_DEFAULT)
      .setCategory(NotificationCompat.CATEGORY_STATUS)
      .setOnlyAlertOnce(true)
      .setAutoCancel(true)
      .setContentIntent(content)
      .build()
    try {
      NotificationManagerCompat.from(context).notify(id, notification)
    } catch (e: SecurityException) {
      Log.w(GuardEventLog.LOG_TAG, "sem permissão de notificação", e)
    }
  }

  private fun ensureChannel(context: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (manager.getNotificationChannel(CHANNEL_ID) != null) return
    val channel = NotificationChannel(CHANNEL_ID, "Aviso de limite de tempo", NotificationManager.IMPORTANCE_DEFAULT)
    channel.description = "Avisa uns minutos antes de o limite de tempo por dia estourar"
    manager.createNotificationChannel(channel)
  }
}
