package dev.pedro.divida.p1alarm

import android.animation.ValueAnimator
import android.app.Activity
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.text.TextUtils
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.view.WindowInsets
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import dev.pedro.divida.p1alarm.theme.DividaTheme

/**
 * Tela cheia do alarme P1: acende a tela, aparece sobre o bloqueio e mostra o
 * prazo, o título da tarefa e dois botões grandes, Concluir e Adiar, que abrem
 * o app por deep link. Views em código, tudo em dp/sp e com as cores de
 * [DividaTheme] (gerado de tokens.json).
 */
class P1AlarmActivity : Activity() {
  private val T = DividaTheme.Dark
  private var taskId: String = ""
  private var alarmId: String = ""
  private var pulse: ValueAnimator? = null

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

  override fun onDestroy() {
    pulse?.cancel()
    super.onDestroy()
  }

  private fun render(intent: Intent) {
    taskId = intent.getStringExtra(EXTRA_TASK_ID) ?: ""
    alarmId = intent.getStringExtra(EXTRA_ID) ?: ""
    val title = intent.getStringExtra(EXTRA_TITLE) ?: "Tarefa"
    val fireAt = intent.getLongExtra(EXTRA_FIRE_AT, 0L)
    setContentView(buildLayout(title, fireAt))
  }

  private fun buildLayout(title: String, fireAt: Long): View {
    val hasTime = fireAt > 0L
    val dueAt = P1AlarmLogic.dueAt(fireAt)
    val p1 = DividaTheme.PriorityDark.P1

    // Meio: selo "P1", hora do prazo, título e situação.
    val middle = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER_HORIZONTAL
    }
    val pill = pill(p1)
    middle.addView(pill, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT))
    startPulse(pill)
    if (hasTime) {
      middle.addView(
        text(P1AlarmLogic.timeText(dueAt, java.util.TimeZone.getDefault()), 72f, T.TEXT, strong = true).apply {
          gravity = Gravity.CENTER
          setPadding(0, dp(DividaTheme.Space.S6), 0, 0)
          includeFontPadding = false
        },
      )
    }
    middle.addView(
      text(title, 26f, T.TEXT, strong = true, lineSpacing = 1.1f).apply {
        gravity = Gravity.CENTER
        maxLines = 3
        ellipsize = TextUtils.TruncateAt.END
        setPadding(0, dp(if (hasTime) DividaTheme.Space.S3 else DividaTheme.Space.S6), 0, 0)
      },
    )
    val status = if (hasTime) P1AlarmLogic.statusText(dueAt, System.currentTimeMillis()) else "Vence agora"
    middle.addView(
      text(status, 16f, T.DANGER, strong = true).apply {
        gravity = Gravity.CENTER
        setPadding(0, dp(DividaTheme.Space.S3), 0, 0)
      },
    )

    val spacerTop = View(this)
    val spacerBottom = View(this)
    val buttons = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      addView(
        button("Concluir", Style.PRIMARY, 64) { go(P1AlarmLogic.completeLink(taskId)) },
        LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT),
      )
      addView(
        button("Adiar", Style.SECONDARY, 56) { go(P1AlarmLogic.postponeLink(taskId)) },
        LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { topMargin = dp(DividaTheme.Space.S3) },
      )
    }

    val column = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      addView(spacerTop, LinearLayout.LayoutParams(MATCH_PARENT, 0, 1f))
      addView(middle, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))
      addView(spacerBottom, LinearLayout.LayoutParams(MATCH_PARENT, 0, 1.2f))
      addView(buttons, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))
    }
    val pad = dp(DividaTheme.Space.S6)
    column.setPadding(pad, dp(DividaTheme.Space.S8), pad, dp(DividaTheme.Space.S6))
    column.setOnApplyWindowInsetsListener { v, insets ->
      val (l, t, r, b) = systemInsets(insets)
      v.setPadding(pad + l, dp(DividaTheme.Space.S8) + t, pad + r, dp(DividaTheme.Space.S6) + b)
      insets
    }

    // Fundo: cor do tema com um halo radial de perigo suave atrás do selo.
    val halo = GradientDrawable().apply {
      gradientType = GradientDrawable.RADIAL_GRADIENT
      gradientRadius = dp(360).toFloat()
      setGradientCenter(0.5f, 0.32f)
      colors = intArrayOf(T.DANGER_SOFT, T.BG)
    }
    return FrameLayout(this).apply {
      setBackgroundColor(T.BG)
      addView(View(this@P1AlarmActivity).apply { background = halo }, MATCH_PARENT, MATCH_PARENT)
      addView(column, MATCH_PARENT, MATCH_PARENT)
      requestApplyInsets()
    }
  }

  /** Pílula "P1" com sino, na cor da prioridade 1 sobre o tom suave de perigo. */
  private fun pill(p1: Int): LinearLayout = LinearLayout(this).apply {
    orientation = LinearLayout.HORIZONTAL
    gravity = Gravity.CENTER_VERTICAL
    setPadding(dp(DividaTheme.Space.S4), dp(DividaTheme.Space.S2), dp(DividaTheme.Space.S5), dp(DividaTheme.Space.S2))
    background = rounded(T.SURFACE, DividaTheme.Radius.FULL, stroke = p1)
    addView(
      ImageView(this@P1AlarmActivity).apply {
        setImageResource(R.drawable.p1_alarm_ic_bell)
        setColorFilter(p1)
        importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
      },
      LinearLayout.LayoutParams(dp(20), dp(20)).apply { rightMargin = dp(DividaTheme.Space.S2) },
    )
    addView(text("P1 VENCENDO", 13f, p1, strong = true).apply {
      letterSpacing = 0.08f
      layoutParams = LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT)
    })
    contentDescription = "Prioridade 1, vencendo"
  }

  /** Sino pulsando de leve; desligado quando o usuário tirou as animações do sistema. */
  private fun startPulse(target: View) {
    val scale = Settings.Global.getFloat(contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f)
    if (scale == 0f) return
    pulse = ValueAnimator.ofFloat(1f, 1.06f).apply {
      duration = 900L
      repeatMode = ValueAnimator.REVERSE
      repeatCount = ValueAnimator.INFINITE
      addUpdateListener {
        val v = it.animatedValue as Float
        target.scaleX = v
        target.scaleY = v
      }
      start()
    }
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

  private enum class Style { PRIMARY, SECONDARY }

  /** Botão como TextView com raio, ondulação ao toque e altura mínima em dp (>= 48). */
  private fun button(label: String, style: Style, minHeightDp: Int, onClick: () -> Unit): TextView =
    TextView(this).apply {
      text = label
      gravity = Gravity.CENTER
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 18f)
      typeface = bold()
      minimumHeight = dp(minHeightDp)
      setPadding(dp(DividaTheme.Space.S4), dp(DividaTheme.Space.S3), dp(DividaTheme.Space.S4), dp(DividaTheme.Space.S3))
      isClickable = true
      isFocusable = true
      contentDescription = label
      val radius = DividaTheme.Radius.MD
      if (style == Style.PRIMARY) {
        setTextColor(T.ON_PRIMARY)
        background = ripple(rounded(T.PRIMARY, radius), 0x33000000)
      } else {
        setTextColor(T.TEXT)
        background = ripple(rounded(Color.TRANSPARENT, radius, stroke = T.BORDER_STRONG), 0x22FFFFFF)
      }
      setOnClickListener { onClick() }
    }

  private fun rounded(color: Int, radiusDp: Int, stroke: Int? = null) = GradientDrawable().apply {
    setColor(color)
    cornerRadius = dp(radiusDp).toFloat()
    if (stroke != null) setStroke(dp(1), stroke)
  }

  private fun ripple(base: GradientDrawable, color: Int): RippleDrawable {
    val mask = GradientDrawable().apply {
      setColor(Color.WHITE)
      cornerRadius = base.cornerRadius
    }
    return RippleDrawable(ColorStateList.valueOf(color), base, mask)
  }

  private fun bold(): Typeface =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) Typeface.create(Typeface.DEFAULT, 700, false)
    else Typeface.create(Typeface.DEFAULT, Typeface.BOLD)

  private fun text(value: String, sizeSp: Float, color: Int, strong: Boolean = false, lineSpacing: Float = 1.2f) =
    TextView(this).apply {
      text = value
      setTextColor(color)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, sizeSp)
      typeface = if (strong) bold() else Typeface.DEFAULT
      setLineSpacing(0f, lineSpacing)
    }

  private fun systemInsets(insets: WindowInsets): List<Int> =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      val i = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout())
      listOf(i.left, i.top, i.right, i.bottom)
    } else {
      @Suppress("DEPRECATION")
      listOf(insets.systemWindowInsetLeft, insets.systemWindowInsetTop, insets.systemWindowInsetRight, insets.systemWindowInsetBottom)
    }

  private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()

  companion object {
    const val EXTRA_ID = "p1_alarm_id"
    const val EXTRA_TASK_ID = "p1_task_id"
    const val EXTRA_TITLE = "p1_title"
    const val EXTRA_FIRE_AT = "p1_fire_at"

    fun intent(context: Context, id: String, taskId: String, title: String, fireAt: Long = 0L): Intent =
      Intent(context, P1AlarmActivity::class.java)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        .putExtra(EXTRA_ID, id)
        .putExtra(EXTRA_TASK_ID, taskId)
        .putExtra(EXTRA_TITLE, title)
        .putExtra(EXTRA_FIRE_AT, fireAt)
  }
}
