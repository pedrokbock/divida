package dev.pedro.divida.focusguard.friction

import android.app.Activity
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.text.InputType
import android.util.TypedValue
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.view.View
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.window.OnBackInvokedDispatcher
import dev.pedro.divida.focusguard.block.NativeUi
import dev.pedro.divida.focusguard.guard.GuardEventLog
import dev.pedro.divida.focusguard.theme.DividaTheme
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
  private val T = DividaTheme.Dark
  private val handler = Handler(Looper.getMainLooper())
  private lateinit var titleView: TextView
  private lateinit var countdownView: TextView
  private lateinit var reasonInput: EditText
  private lateinit var continueButton: TextView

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
    NativeUi.applyStyle(continueButton, NativeUi.ButtonStyle.DISABLED)
    handler.removeCallbacks(tickRunnable)
    tickRunnable.run()

    record("friction_shown", JSONObject().put("delayMs", delay))
  }

  private fun updateCountdown() {
    val remainingMs = unlockAtElapsed - SystemClock.elapsedRealtime()
    if (remainingMs <= 0L) {
      countdownView.text = "Pode seguir, se ainda quiser."
      NativeUi.applyStyle(continueButton, NativeUi.ButtonStyle.SECONDARY)
      continueButton.text = "Seguir"
      continueButton.contentDescription = "Seguir"
      return
    }
    val seconds = (remainingMs + 999L) / 1000L
    countdownView.text = "Respira. $seconds s"
    NativeUi.applyStyle(continueButton, NativeUi.ButtonStyle.DISABLED)
    continueButton.text = "Seguir ($seconds)"
    continueButton.contentDescription = "Seguir, disponível em $seconds segundos"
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

  private fun buildLayout(): View {
    val ui = NativeUi
    val content = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      // Evita o teclado abrir sozinho no campo do motivo.
      isFocusableInTouchMode = true
    }
    titleView = ui.text(this, "", 28f, T.TEXT, strong = true, lineSpacing = 1.1f)
    content.addView(titleView)

    // Contagem: cartão discreto, o número é o destaque.
    countdownView = ui.text(this, "", 20f, T.TEXT_MUTED).apply {
      setPadding(dp(DividaTheme.Space.S4), dp(DividaTheme.Space.S4), dp(DividaTheme.Space.S4), dp(DividaTheme.Space.S4))
      background = ui.rounded(this@FrictionActivity, T.SURFACE, DividaTheme.Radius.MD, stroke = T.BORDER)
    }
    content.addView(countdownView, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply {
      topMargin = dp(DividaTheme.Space.S5)
    })

    content.addView(ui.text(this, "Por que está abrindo?", 16f, T.TEXT, strong = true).apply {
      setPadding(0, dp(DividaTheme.Space.S8), 0, dp(DividaTheme.Space.S2))
    })
    reasonInput = EditText(this).apply {
      hint = "Opcional. Ex.: responder uma mensagem"
      setHintTextColor(T.TEXT_FAINT)
      setTextColor(T.TEXT)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
      inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
      maxLines = 3
      minimumHeight = dp(52)
      setPadding(dp(DividaTheme.Space.S4), dp(DividaTheme.Space.S3), dp(DividaTheme.Space.S4), dp(DividaTheme.Space.S3))
      background = ui.rounded(this@FrictionActivity, T.SURFACE_SUNKEN, DividaTheme.Radius.SM, stroke = T.BORDER_STRONG)
    }
    content.addView(reasonInput, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))

    val scroll = ScrollView(this).apply {
      isFillViewport = true
      isVerticalScrollBarEnabled = false
      addView(content, MATCH_PARENT, WRAP_CONTENT)
    }

    // Saídas fixas no rodapé: "Voltar" é a ação principal desde o início; "Seguir" espera a contagem.
    val footer = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(0, dp(DividaTheme.Space.S3), 0, 0)
    }
    footer.addView(ui.button(this, "Voltar", NativeUi.ButtonStyle.PRIMARY, minHeightDp = 56) { goBack("button") },
      LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))
    continueButton = ui.button(this, "Seguir", NativeUi.ButtonStyle.DISABLED) { goOn() }
    footer.addView(continueButton, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply {
      topMargin = dp(DividaTheme.Space.S2)
    })

    val root = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      setBackgroundColor(T.BG)
      addView(scroll, LinearLayout.LayoutParams(MATCH_PARENT, 0, 1f))
      addView(footer, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))
    }
    val pad = dp(DividaTheme.Space.S5)
    ui.padForSystemBars(root, pad, dp(DividaTheme.Space.S10), pad, dp(DividaTheme.Space.S5))
    return root
  }

  private fun dp(value: Int): Int = NativeUi.dp(this, value)

  companion object {
    const val EXTRA_PACKAGE = "dev.pedro.divida.focusguard.FRICTION_PACKAGE"
    const val EXTRA_DELAY_MS = "dev.pedro.divida.focusguard.FRICTION_DELAY_MS"
    private const val DEFAULT_DELAY_MS = 10_000L
    private const val TICK_MS = 250L
  }
}
