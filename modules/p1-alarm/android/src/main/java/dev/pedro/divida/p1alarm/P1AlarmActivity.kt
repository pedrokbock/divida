package dev.pedro.divida.p1alarm

import android.app.Activity
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.net.Uri
import android.os.Bundle
import android.view.Gravity
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView

/**
 * Tela cheia do alarme P1: acende a tela, aparece sobre o bloqueio e mostra o
 * título da tarefa com Concluir e Adiar, que abrem o app por deep link.
 */
class P1AlarmActivity : Activity() {
  private var taskId: String = ""
  private var alarmId: String = ""

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    // setShowWhenLocked/setTurnScreenOn já estão no manifesto; as flags cobrem aparelhos antigos.
    @Suppress("DEPRECATION")
    window.addFlags(
      WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON or
        WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
        WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON,
    )
    render(intent)
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    render(intent)
  }

  private fun render(intent: Intent) {
    taskId = intent.getStringExtra(EXTRA_TASK_ID) ?: ""
    alarmId = intent.getStringExtra(EXTRA_ID) ?: ""
    val title = intent.getStringExtra(EXTRA_TITLE) ?: "Tarefa"

    val root = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER
      setBackgroundColor(Color.parseColor("#0E0F11"))
      setPadding(64, 64, 64, 64)
    }
    root.addView(label("P1 VENCENDO AGORA", 14f, "#D4F35B", bold = true))
    root.addView(label(title, 28f, "#FFFFFF", bold = true, top = 32))
    root.addView(button("Concluir", "#D4F35B", "#0E0F11") { go(P1AlarmLogic.completeLink(taskId)) })
    root.addView(button("Adiar", "#2A2C30", "#FFFFFF") { go(P1AlarmLogic.postponeLink(taskId)) })
    setContentView(root)
  }

  private fun go(link: String) {
    dismissNotification()
    try {
      startActivity(
        Intent(Intent.ACTION_VIEW, Uri.parse(link))
          .setPackage(packageName)
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
      )
    } catch (_: Exception) {
      // Rota não resolveu: abre o app na tela inicial.
      packageManager.getLaunchIntentForPackage(packageName)?.let {
        startActivity(it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      }
    }
    finish()
  }

  private fun dismissNotification() {
    val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    nm.cancel(P1AlarmLogic.notificationId(alarmId))
  }

  private fun label(text: String, size: Float, color: String, bold: Boolean, top: Int = 0) =
    TextView(this).apply {
      this.text = text
      textSize = size
      setTextColor(Color.parseColor(color))
      gravity = Gravity.CENTER
      if (bold) setTypeface(typeface, Typeface.BOLD)
      setPadding(0, top, 0, 0)
    }

  private fun button(text: String, bg: String, fg: String, onClick: () -> Unit) =
    Button(this).apply {
      this.text = text
      setBackgroundColor(Color.parseColor(bg))
      setTextColor(Color.parseColor(fg))
      layoutParams = LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.MATCH_PARENT, 168,
      ).apply { topMargin = 32 }
      setOnClickListener { onClick() }
    }

  companion object {
    const val EXTRA_ID = "p1_alarm_id"
    const val EXTRA_TASK_ID = "p1_task_id"
    const val EXTRA_TITLE = "p1_title"

    fun intent(context: Context, id: String, taskId: String, title: String): Intent =
      Intent(context, P1AlarmActivity::class.java)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        .putExtra(EXTRA_ID, id)
        .putExtra(EXTRA_TASK_ID, taskId)
        .putExtra(EXTRA_TITLE, title)
  }
}
