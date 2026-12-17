package dev.pedro.divida.focusguard.block

import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.os.Build
import android.os.Bundle
import android.util.TypedValue
import android.view.Gravity
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.window.OnBackInvokedDispatcher

/**
 * Tela cheia que aparece por cima do app bloqueado. Feita com Views em código
 * (sem layout XML nem biblioteca nova) porque é simples e precisa abrir rápido.
 *
 * Qualquer saída (voltar, botão "Fechar") leva para a tela inicial do Android,
 * nunca de volta ao app bloqueado. "Abrir o Dívida" abre o app pra concluir ou
 * arquivar as tarefas. No manifesto: excludeFromRecents e singleTask com
 * taskAffinity própria, pra não aparecer nos recentes nem empilhar cópias.
 */
class BlockActivity : Activity() {
  private lateinit var reasonView: TextView
  private lateinit var listView: LinearLayout

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    setContentView(buildLayout())
    bind(intent)

    // Android 13+: o "voltar" chega por aqui quando o callback está ativo.
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      onBackInvokedDispatcher.registerOnBackInvokedCallback(
        OnBackInvokedDispatcher.PRIORITY_DEFAULT
      ) { goHome() }
    }
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    bind(intent)
  }

  @Deprecated("Usado só até o Android 12; no 13+ vale o OnBackInvokedCallback")
  override fun onBackPressed() {
    goHome()
  }

  private fun bind(intent: Intent) {
    val reason = intent.getStringExtra(EXTRA_REASON) ?: "app"
    reasonView.text = when (reason) {
      "instagram_reels" -> "Reels do Instagram bloqueado."
      "youtube_shorts" -> "Shorts do YouTube bloqueado."
      else -> "Este app está bloqueado."
    } + " Conclua ou arquive as tarefas atrasadas para liberar."

    listView.removeAllViews()
    val titles = intent.getStringArrayListExtra(EXTRA_TITLES).orEmpty()
    if (titles.isEmpty()) {
      listView.addView(text("Há tarefas atrasadas.", 16f, LIGHT))
    }
    for (title in titles) {
      listView.addView(text("• $title", 17f, Color.WHITE).apply { setPadding(0, dp(6), 0, dp(6)) })
    }
  }

  private fun openDivida() {
    val launch = packageManager.getLaunchIntentForPackage(packageName)
    if (launch != null) {
      launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      startActivity(launch)
    }
    finish()
  }

  /** Vai para a tela inicial do Android e fecha o bloqueio. */
  private fun goHome() {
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

  private fun buildLayout(): ScrollView {
    val root = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER_HORIZONTAL
      setPadding(dp(28), dp(72), dp(28), dp(40))
    }
    root.addView(text("Vídeos curtos bloqueados", 26f, Color.WHITE).apply {
      setTypeface(typeface, Typeface.BOLD)
    })
    reasonView = text("", 16f, LIGHT).apply { setPadding(0, dp(12), 0, dp(24)) }
    root.addView(reasonView)
    root.addView(text("Tarefas atrasadas", 14f, LIGHT).apply {
      setTypeface(typeface, Typeface.BOLD)
      setPadding(0, 0, 0, dp(4))
    })
    listView = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
    root.addView(listView, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))

    root.addView(Button(this).apply {
      text = "Abrir o Dívida"
      isAllCaps = false
      setOnClickListener { openDivida() }
    }, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { topMargin = dp(36) })

    root.addView(Button(this).apply {
      text = "Fechar"
      isAllCaps = false
      setOnClickListener { goHome() }
    }, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { topMargin = dp(8) })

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
    const val EXTRA_REASON = "dev.pedro.divida.focusguard.REASON"
    const val EXTRA_TITLES = "dev.pedro.divida.focusguard.TITLES"
    private val BACKGROUND = Color.rgb(0x12, 0x12, 0x14)
    private val LIGHT = Color.rgb(0xC8, 0xC8, 0xCC)
  }
}
