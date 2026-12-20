package dev.pedro.divida.focusguard.block

import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.window.OnBackInvokedDispatcher
import dev.pedro.divida.focusguard.R

/**
 * Tela cheia que aparece por cima do app bloqueado. Feita com Views em código
 * (sem layout XML nem biblioteca nova) porque precisa abrir rápido. Os textos
 * vêm de [BlockCopy], que é testado na JVM.
 *
 * Saídas:
 * - "Resolver no Dívida" abre o app pra concluir ou arquivar.
 * - Reels e Shorts: "Voltar pro feed" (e o voltar do Android) só fecha esta
 *   tela. O serviço de Accessibility já levou o app pra aba Início, então a
 *   pessoa continua no Instagram ou no YouTube, fora dos vídeos curtos.
 * - App inteiro: "Sair do app" (e o voltar) leva pra tela inicial do Android.
 *
 * No manifesto: excludeFromRecents e singleTask com taskAffinity própria, pra
 * não aparecer nos recentes nem empilhar cópias.
 */
class BlockActivity : Activity() {
  private var leavesApp = true

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    render(intent)

    // Android 13+: o "voltar" chega por aqui quando o callback está ativo.
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      onBackInvokedDispatcher.registerOnBackInvokedCallback(
        OnBackInvokedDispatcher.PRIORITY_DEFAULT
      ) { leave() }
    }
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    render(intent)
  }

  @Deprecated("Usado só até o Android 12; no 13+ vale o OnBackInvokedCallback")
  override fun onBackPressed() {
    leave()
  }

  private fun render(intent: Intent) {
    val titles = intent.getStringArrayListExtra(EXTRA_TITLES).orEmpty()
    val dueAt = intent.getLongArrayExtra(EXTRA_DUE_AT) ?: LongArray(0)
    val tasks = titles.mapIndexed { i, title -> title to (dueAt.getOrNull(i) ?: 0L) }
    val copy = BlockCopy.build(
      reason = intent.getStringExtra(EXTRA_REASON) ?: "app",
      tasks = tasks,
      now = System.currentTimeMillis(),
      appLabel = intent.getStringExtra(EXTRA_PACKAGE)?.let(::labelOf),
    )
    leavesApp = copy.secondaryLeavesApp
    setContentView(buildLayout(copy))
  }

  private fun labelOf(pkg: String): String? = try {
    packageManager.getApplicationLabel(packageManager.getApplicationInfo(pkg, 0)).toString()
  } catch (_: Exception) {
    null
  }

  private fun openDivida() {
    val launch = packageManager.getLaunchIntentForPackage(packageName)
    if (launch != null) {
      launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      startActivity(launch)
    }
    finish()
  }

  /** Saída sem resolver: volta pro feed (Reels/Shorts) ou pra tela inicial (app inteiro). */
  private fun leave() {
    if (leavesApp) {
      val home = Intent(Intent.ACTION_MAIN)
        .addCategory(Intent.CATEGORY_HOME)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      try {
        startActivity(home)
      } catch (_: Exception) {
        // Sem launcher (improvável): só fecha.
      }
    }
    finish()
  }

  private fun buildLayout(copy: BlockCopy): ScrollView {
    val root = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(dp(26), dp(64), dp(26), dp(32))
    }

    // Parte de cima: selo, título, explicação e tarefas.
    val top = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
    top.addView(lockBadge(), LinearLayout.LayoutParams(dp(56), dp(56)))
    top.addView(text(copy.kicker.uppercase(), 13f, ACCENT, bold = true).apply {
      letterSpacing = 0.08f
      setPadding(0, dp(20), 0, 0)
    })
    top.addView(text(copy.title, 34f, TEXT, bold = true).apply {
      setPadding(0, dp(10), 0, 0)
      setLineSpacing(0f, 1.05f)
    })
    top.addView(text(copy.body, 16f, MUTED).apply {
      setPadding(0, dp(12), 0, 0)
      setLineSpacing(0f, 1.3f)
    })
    for (task in copy.tasks.take(MAX_TASKS)) {
      top.addView(taskCard(task), LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply {
        topMargin = dp(12)
      })
    }
    if (copy.tasks.size > MAX_TASKS) {
      top.addView(text("e mais ${copy.tasks.size - MAX_TASKS}…", 14f, MUTED).apply {
        setPadding(0, dp(10), 0, 0)
      })
    }
    root.addView(top, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))

    // Empurra os botões pro rodapé quando sobra espaço.
    root.addView(View(this), LinearLayout.LayoutParams(MATCH_PARENT, 0, 1f))

    root.addView(button(copy.primaryLabel, filled = true) { openDivida() },
      LinearLayout.LayoutParams(MATCH_PARENT, dp(56)).apply { topMargin = dp(32) })
    root.addView(button(copy.secondaryLabel, filled = false) { leave() },
      LinearLayout.LayoutParams(MATCH_PARENT, dp(56)).apply { topMargin = dp(10) })
    root.addView(text(copy.footer, 13f, MUTED).apply {
      gravity = Gravity.CENTER
      setPadding(0, dp(14), 0, 0)
    })

    return ScrollView(this).apply {
      setBackgroundColor(BACKGROUND)
      isFillViewport = true
      addView(root, MATCH_PARENT, WRAP_CONTENT)
    }
  }

  private fun lockBadge(): ImageView = ImageView(this).apply {
    setImageResource(R.drawable.focus_guard_ic_shield)
    setColorFilter(ACCENT)
    scaleType = ImageView.ScaleType.CENTER_INSIDE
    setPadding(dp(14), dp(14), dp(14), dp(14))
    background = rounded(BADGE, dp(18).toFloat())
    importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
  }

  private fun taskCard(task: BlockCopy.TaskLine): LinearLayout = LinearLayout(this).apply {
    orientation = LinearLayout.VERTICAL
    setPadding(dp(16), dp(14), dp(16), dp(14))
    background = rounded(CARD, dp(16).toFloat(), stroke = ACCENT)
    addView(text(task.title, 16f, TEXT, bold = true))
    addView(text(task.late, 13f, ACCENT).apply { setPadding(0, dp(4), 0, 0) })
  }

  private fun button(label: String, filled: Boolean, onClick: () -> Unit): TextView =
    TextView(this).apply {
      text = label
      gravity = Gravity.CENTER
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
      setTypeface(typeface, Typeface.BOLD)
      setTextColor(if (filled) BACKGROUND else TEXT)
      background = if (filled) rounded(PRIMARY, dp(16).toFloat())
      else rounded(Color.TRANSPARENT, dp(16).toFloat(), stroke = OUTLINE)
      isClickable = true
      isFocusable = true
      contentDescription = label
      setOnClickListener { onClick() }
    }

  private fun rounded(color: Int, radius: Float, stroke: Int? = null) = GradientDrawable().apply {
    setColor(color)
    cornerRadius = radius
    if (stroke != null) setStroke(dp(1), stroke)
  }

  private fun text(value: String, sizeSp: Float, color: Int, bold: Boolean = false) =
    TextView(this).apply {
      text = value
      setTextColor(color)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, sizeSp)
      if (bold) setTypeface(typeface, Typeface.BOLD)
      layoutParams = LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT)
    }

  private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()

  companion object {
    const val EXTRA_REASON = "dev.pedro.divida.focusguard.REASON"
    const val EXTRA_TITLES = "dev.pedro.divida.focusguard.TITLES"
    const val EXTRA_DUE_AT = "dev.pedro.divida.focusguard.DUE_AT"
    const val EXTRA_PACKAGE = "dev.pedro.divida.focusguard.PACKAGE"
    private const val MAX_TASKS = 3
    // Direção visual A (Grafite), escolhida em 19/12/2026: a mesma do app.
    private val BACKGROUND = Color.rgb(0x0E, 0x0F, 0x11)
    private val TEXT = Color.rgb(0xF2, 0xF2, 0xEE)
    private val CARD = Color.rgb(0x1A, 0x1C, 0x1F)
    private val BADGE = Color.rgb(0x2A, 0x1E, 0x14)
    private val MUTED = Color.rgb(0xB7, 0xBA, 0xC0)
    private val ACCENT = Color.rgb(0xFF, 0x8A, 0x4C)
    private val PRIMARY = Color.rgb(0xD4, 0xF3, 0x5B)
    private val OUTLINE = Color.rgb(0x33, 0x36, 0x3B)
  }
}
