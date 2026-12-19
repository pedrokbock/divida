package dev.pedro.divida.focusguard.friction

import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.text.InputType
import android.util.TypedValue
import android.view.Gravity
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.window.OnBackInvokedDispatcher
import dev.pedro.divida.focusguard.guard.GuardEventLog
import org.json.JSONObject

/**
 * Tela de atrito (PROJETO.md, seção 3.6): aparece por cima de um app vigiado
 * quando não há dívida. Respiro com contagem, a pergunta "por que está abrindo?"
 * (resposta opcional) e duas saídas:
 *
 * - "Voltar" (destacado, liberado desde o início): vai pra tela inicial.
 * - "Seguir" (só depois da contagem): grava a liberação do app em FrictionPrefs
 *   e fecha esta tela, devolvendo o app que estava por baixo.
 *
 * Sair de outro jeito (botão início, apagar a tela) conta como voltar. Mesmo
 * estilo e mesmas flags de manifesto da BlockActivity.
 */
class FrictionActivity : Activity() {
  private val handler = Handler(Looper.getMainLooper())
  private lateinit var titleView: TextView
  private lateinit var countdownView: TextView
  private lateinit var reasonInput: EditText
  private lateinit var continueButton: Button

  private var targetPackage = ""
  private var unlockAtElapsed = 0L
  /** true depois de "Voltar" ou "Seguir": não registra a saída de novo no onStop. */
  private var decided = false

  private val tickRunnable = object : Runnable {
    override fun run() {
      updateCountdown()
      if (!continueButton.isEnabled) handler.postDelayed(this, TICK_MS)
    }
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    setContentView(buildLayout())
    bind(intent)

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      onBackInvokedDispatcher.registerOnBackInvokedCallback(
        OnBackInvokedDispatcher.PRIORITY_DEFAULT
      ) { goBack("back") }
    }
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    bind(intent)
  }

  override fun onStop() {
    super.onStop()
    // Saiu sem escolher (início, recentes, tela apagada): conta como desistir.
    if (!decided && !isChangingConfigurations) {
      decided = true
      record("friction_back", JSONObject().put("via", "left"))
      finish()
    }
  }

  override fun onDestroy() {
    handler.removeCallbacks(tickRunnable)
    super.onDestroy()
  }

  @Deprecated("Usado só até o Android 12; no 13+ vale o OnBackInvokedCallback")
  override fun onBackPressed() {
    goBack("back")
  }

  /** Cada abertura (nova ou reaproveitada) recomeça a contagem e registra friction_shown. */
  private fun bind(intent: Intent) {
    targetPackage = intent.getStringExtra(EXTRA_PACKAGE).orEmpty()
    val delay = intent.getLongExtra(EXTRA_DELAY_MS, DEFAULT_DELAY_MS).coerceAtLeast(0L)
    unlockAtElapsed = SystemClock.elapsedRealtime() + delay
    decided = false

    titleView.text = "Você vai abrir ${FrictionPolicy.appName(targetPackage)}."
    reasonInput.setText("")
    continueButton.isEnabled = false
    handler.removeCallbacks(tickRunnable)
    tickRunnable.run()

    record("friction_shown", JSONObject().put("delayMs", delay))
  }

  private fun updateCountdown() {
    val remainingMs = unlockAtElapsed - SystemClock.elapsedRealtime()
    if (remainingMs <= 0L) {
      countdownView.text = "Pode seguir, se ainda quiser."
      continueButton.isEnabled = true
      continueButton.text = "Seguir"
      continueButton.alpha = 1f
      return
    }
    val seconds = (remainingMs + 999L) / 1000L
    countdownView.text = "Respira. $seconds s"
    continueButton.isEnabled = false
    continueButton.text = "Seguir ($seconds)"
    continueButton.alpha = 0.5f
  }

  private fun goBack(via: String) {
    if (!decided) {
      decided = true
      record("friction_back", JSONObject().put("via", via))
    }
    val home = Intent(Intent.ACTION_MAIN)
      .addCategory(Intent.CATEGORY_HOME)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    try {
      startActivity(home)
    } catch (_: Exception) {
      // Sem launcher (improvável): só fecha.
    }
    finish()
  }

  private fun goOn() {
    if (SystemClock.elapsedRealtime() < unlockAtElapsed || decided) return
    decided = true
    if (targetPackage.isNotEmpty()) {
      FrictionPrefs.release(this, targetPackage, System.currentTimeMillis())
    }
    val meta = JSONObject()
    FrictionPolicy.cleanReason(reasonInput.text?.toString())?.let { meta.put("reason", it) }
    record("friction_continued", meta)
    // Fechar devolve o app que estava por baixo (esta tela tem tarefa própria).
    finish()
  }

  private fun record(type: String, meta: JSONObject) {
    GuardEventLog.record(this, type, meta.put("package", targetPackage).toString())
  }

  private fun buildLayout(): ScrollView {
    val root = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER_HORIZONTAL
      setPadding(dp(28), dp(72), dp(28), dp(40))
      // Evita o teclado abrir sozinho no campo do motivo.
      isFocusableInTouchMode = true
    }
    titleView = text("", 26f, TEXT).apply { setTypeface(typeface, Typeface.BOLD) }
    root.addView(titleView)

    countdownView = text("", 18f, LIGHT).apply { setPadding(0, dp(16), 0, dp(28)) }
    root.addView(countdownView)

    root.addView(text("Por que está abrindo?", 18f, TEXT).apply {
      setTypeface(typeface, Typeface.BOLD)
      setPadding(0, 0, 0, dp(8))
    })
    reasonInput = EditText(this).apply {
      hint = "Opcional. Ex.: responder uma mensagem"
      setHintTextColor(HINT)
      setTextColor(TEXT)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
      inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
      maxLines = 3
    }
    root.addView(reasonInput, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))

    root.addView(Button(this).apply {
      text = "Voltar"
      isAllCaps = false
      setTextColor(ON_ACCENT)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 18f)
      setTypeface(typeface, Typeface.BOLD)
      background = GradientDrawable().apply {
        setColor(ACCENT)
        cornerRadius = dp(12).toFloat()
      }
      minHeight = dp(56)
      setOnClickListener { goBack("button") }
    }, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { topMargin = dp(36) })

    continueButton = Button(this).apply {
      text = "Seguir"
      isAllCaps = false
      isEnabled = false
      setOnClickListener { goOn() }
    }
    root.addView(continueButton, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply {
      topMargin = dp(12)
    })

    return ScrollView(this).apply {
      setBackgroundColor(BACKGROUND)
      isFillViewport = true
      addView(root, MATCH_PARENT, WRAP_CONTENT)
    }
  }

  private fun text(value: String, sizeSp: Float, color: Int) = TextView(this).apply {
    text = value
    setTextColor(color)
    setTextSize(TypedValue.COMPLEX_UNIT_SP, sizeSp)
    layoutParams = LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT)
  }

  private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()

  companion object {
    const val EXTRA_PACKAGE = "dev.pedro.divida.focusguard.FRICTION_PACKAGE"
    const val EXTRA_DELAY_MS = "dev.pedro.divida.focusguard.FRICTION_DELAY_MS"
    private const val DEFAULT_DELAY_MS = 10_000L
    private const val TICK_MS = 250L
    // Direção visual A (Grafite), a mesma do app e da tela de bloqueio.
    private val BACKGROUND = Color.rgb(0x0E, 0x0F, 0x11)
    private val TEXT = Color.rgb(0xF2, 0xF2, 0xEE)
    private val LIGHT = Color.rgb(0xB7, 0xBA, 0xC0)
    private val HINT = Color.rgb(0x8C, 0x90, 0x96)
    private val ACCENT = Color.rgb(0xD4, 0xF3, 0x5B)
    private val ON_ACCENT = Color.rgb(0x0E, 0x0F, 0x11)
  }
}
