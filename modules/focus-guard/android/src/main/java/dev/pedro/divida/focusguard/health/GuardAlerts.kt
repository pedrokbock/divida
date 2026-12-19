package dev.pedro.divida.focusguard.health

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
import dev.pedro.divida.focusguard.guard.GuardEventLog
import dev.pedro.divida.focusguard.guard.Permissions

/**
 * Notificação "Bloqueio desligado": canal próprio de alta importância, uma por
 * causa (id fixo por causa, então repetir só substitui). Tocar abre a tela de
 * saúde do app pelo link divida://saude (scheme do app.json).
 */
object GuardAlerts {
  private const val CHANNEL_ID = "focus_guard_alerts"
  private const val DEEP_LINK = "divida://saude"
  private const val BASE_ID = 4300

  private val CAUSE_IDS = listOf(
    OffCause.SERVICE_DEAD,
    OffCause.SERVICE_STOPPED,
    OffCause.PERMISSION_USAGE,
    OffCause.PERMISSION_OVERLAY,
    OffCause.PERMISSION_ACCESSIBILITY,
  )

  private fun idFor(cause: String): Int {
    val index = CAUSE_IDS.indexOf(cause)
    return BASE_ID + if (index >= 0) index else (cause.hashCode() and 0xff) + CAUSE_IDS.size
  }

  private fun text(cause: String): String = when (cause) {
    OffCause.SERVICE_DEAD ->
      "O serviço de bloqueio parou e não voltou sozinho. Toque para religar."
    OffCause.PERMISSION_USAGE ->
      "O Acesso ao uso foi desligado: TikTok e Kwai não estão bloqueados."
    OffCause.PERMISSION_OVERLAY ->
      "A permissão de sobrepor a outros apps foi desligada: a tela de bloqueio não abre."
    OffCause.PERMISSION_ACCESSIBILITY ->
      "A Acessibilidade do Dívida foi desligada: Reels e Shorts não estão bloqueados."
    else -> "O bloqueio de vídeos curtos está desligado. Toque para ver o que falta."
  }

  fun show(context: Context, cause: String) {
    if (!Permissions.hasNotifications(context)) return
    try {
      ensureChannel(context)
      val intent = Intent(Intent.ACTION_VIEW, Uri.parse(DEEP_LINK))
        .setPackage(context.packageName)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      val content = PendingIntent.getActivity(
        context,
        idFor(cause),
        intent,
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
      )
      val body = text(cause)
      val notification = NotificationCompat.Builder(context, CHANNEL_ID)
        .setSmallIcon(R.drawable.focus_guard_ic_shield)
        .setContentTitle("Bloqueio desligado")
        .setContentText(body)
        .setStyle(NotificationCompat.BigTextStyle().bigText(body))
        .setPriority(NotificationCompat.PRIORITY_HIGH)
        .setCategory(NotificationCompat.CATEGORY_ERROR)
        .setOnlyAlertOnce(true)
        .setAutoCancel(true)
        .setContentIntent(content)
        .build()
      NotificationManagerCompat.from(context).notify(idFor(cause), notification)
    } catch (e: SecurityException) {
      Log.w(GuardEventLog.LOG_TAG, "sem permissão de notificação", e)
    } catch (e: Exception) {
      Log.w(GuardEventLog.LOG_TAG, "falha ao notificar bloqueio desligado", e)
    }
  }

  fun cancel(context: Context, cause: String) {
    try {
      NotificationManagerCompat.from(context).cancel(idFor(cause))
    } catch (_: Exception) {
    }
  }

  private fun ensureChannel(context: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (manager.getNotificationChannel(CHANNEL_ID) != null) return
    val channel = NotificationChannel(CHANNEL_ID, "Bloqueio desligado", NotificationManager.IMPORTANCE_HIGH)
    channel.description = "Avisa na hora quando o bloqueio de vídeos curtos para de funcionar"
    manager.createNotificationChannel(channel)
  }
}
