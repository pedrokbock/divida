package dev.pedro.divida.p1alarm

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.os.Build
import androidx.core.app.NotificationCompat

/**
 * Chega a hora do alarme: posta a notificação com full-screen intent. Com o
 * celular bloqueado ou em uso o sistema abre a P1AlarmActivity direto; se a
 * permissão de tela cheia foi revogada, vira heads-up comum (falha graciosa).
 */
class P1AlarmReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val id = intent.getStringExtra(P1AlarmScheduler.EXTRA_ID) ?: return
    val entry = P1AlarmStore.get(context, id) ?: return
    P1AlarmStore.remove(context, id)
    post(context, entry)
  }

  companion object {
    const val CHANNEL_ID = "p1-alarm-fullscreen"

    fun post(context: Context, e: P1AlarmStore.Entry) {
      val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      ensureChannel(nm)
      val screen = P1AlarmActivity.intent(context, e.id, e.taskId, e.title, e.fireAt)
      val flags = PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
      val pi = PendingIntent.getActivity(context, P1AlarmLogic.notificationId(e.id), screen, flags)
      val notification = NotificationCompat.Builder(context, CHANNEL_ID)
        .setSmallIcon(context.applicationInfo.icon)
        .setContentTitle("P1 vencendo agora")
        .setContentText(e.title)
        .setCategory(NotificationCompat.CATEGORY_ALARM)
        .setPriority(NotificationCompat.PRIORITY_MAX)
        .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
        .setOngoing(true)
        .setAutoCancel(true)
        .setContentIntent(pi)
        .setFullScreenIntent(pi, true)
        .build()
      notification.flags = notification.flags or Notification.FLAG_INSISTENT
      nm.notify(P1AlarmLogic.notificationId(e.id), notification)
    }

    private fun ensureChannel(nm: NotificationManager) {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
      if (nm.getNotificationChannel(CHANNEL_ID) != null) return
      val channel = NotificationChannel(CHANNEL_ID, "Alarme de tarefa P1", NotificationManager.IMPORTANCE_HIGH)
      channel.description = "Alarme em tela cheia quando uma tarefa P1 está vencendo."
      channel.enableVibration(true)
      channel.vibrationPattern = longArrayOf(0, 600, 300, 600, 300, 600)
      channel.lockscreenVisibility = Notification.VISIBILITY_PUBLIC
      channel.setSound(
        RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM),
        AudioAttributes.Builder()
          .setUsage(AudioAttributes.USAGE_ALARM)
          .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
          .build(),
      )
      // Por cima do "Não perturbe" só se o usuário liberar o app nos ajustes do Android.
      channel.setBypassDnd(true)
      nm.createNotificationChannel(channel)
    }
  }
}
