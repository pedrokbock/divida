package dev.pedro.divida.focusguard.block

import android.app.Activity
import android.content.Intent
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.window.OnBackInvokedDispatcher
import dev.pedro.divida.focusguard.R
import dev.pedro.divida.focusguard.guard.UsageSummary
import dev.pedro.divida.focusguard.theme.DividaTheme

/**
 * Tela cheia que aparece por cima do app bloqueado. Feita com Views em código
 * (sem layout XML nem biblioteca nova) porque precisa abrir rápido. Os textos
 * vêm de [BlockCopy], que é testado na JVM.
 *
 * Saídas:
 * - Com dívida: cada tarefa tem "Concluir" e "Arquivar", que abrem o Dívida direto
 *   na rota de resolução por deep link `divida://resolver/<taskId>?acao=concluir`
 *   ou `?acao=arquivar` (contrato em docs/tela-de-bloqueio.md). A rota é do JS: o
 *   Kotlin nunca abre o banco, só emite o link com o id que veio no snapshot.
 *   "Resolver no Dívida" abre o app na tela inicial dele.
 * - Sem dívida (bloqueio de controle): mostra quanto a pessoa já usou o app hoje,
 *   lido direto do UsageStats; sem "Acesso ao uso" a linha some (não inventa número).
 * - Reels e Shorts: "Voltar pro feed" (e o voltar do Android) só fecha esta
 *   tela. O serviço de Accessibility já levou o app pra aba Início, então a
 *   pessoa continua no Instagram ou no YouTube, fora dos vídeos curtos.
 * - App inteiro: "Sair do app" (e o voltar) leva pra tela inicial do Android.
 *
 * No manifesto: excludeFromRecents e singleTask com taskAffinity própria, pra
 * não aparecer nos recentes nem empilhar cópias.
 */
class BlockActivity : Activity() {
  private val T = DividaTheme.Dark
  private var leavesApp = true
  private var usageSlot: LinearLayout? = null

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
    val ids = intent.getStringArrayListExtra(EXTRA_IDS).orEmpty()
    val dueAt = intent.getLongArrayExtra(EXTRA_DUE_AT) ?: LongArray(0)
    val tasks = titles.mapIndexed { i, title ->
      BlockCopy.BlockTask(ids.getOrNull(i).orEmpty(), title, dueAt.getOrNull(i) ?: 0L)
    }
    val reason = intent.getStringExtra(EXTRA_REASON) ?: "app"
    val pkg = intent.getStringExtra(EXTRA_PACKAGE)
    val label = pkg?.let(::labelOf)
    // Limite de tempo por dia estourado (ADR 0017): sem ele, a extra vem ausente.
    val limitMs = intent.getLongExtra(EXTRA_LIMIT_MS, 0L)
    val limit = if (limitMs > 0L) {
      BlockCopy.LimitInfo(
        label = intent.getStringExtra(EXTRA_LIMIT_LABEL).orEmpty(),
        limitMs = limitMs,
        usedMs = intent.getLongExtra(EXTRA_LIMIT_USED_MS, 0L),
      )
    } else {
      null
    }
    val copy = BlockCopy.build(
      reason = reason,
      tasks = tasks,
      now = System.currentTimeMillis(),
      appLabel = label,
      limit = limit,
    )
    leavesApp = copy.secondaryLeavesApp
    usageSlot = null
    setContentView(buildLayout(copy))
    if (copy.tasks.isEmpty() && limit == null && pkg != null) loadUsageToday(pkg, label, wholeApp = reason == "app")
  }

  /**
   * Sem dívida: "quanto você já usou hoje" do app bloqueado, lido do UsageStats.
   * Fora da thread principal pra a tela abrir na hora; se falhar ou não houver
   * permissão, a linha simplesmente não aparece (falha aberta, sem número inventado).
   */
  private fun loadUsageToday(pkg: String, label: String?, wholeApp: Boolean) {
    val slot = usageSlot ?: return
    Thread {
      val line = try {
        val now = System.currentTimeMillis()
        val startOfDay = java.util.Calendar.getInstance().apply {
          timeInMillis = now
          set(java.util.Calendar.HOUR_OF_DAY, 0)
          set(java.util.Calendar.MINUTE, 0)
          set(java.util.Calendar.SECOND, 0)
          set(java.util.Calendar.MILLISECOND, 0)
        }.timeInMillis
        val usage = UsageSummary.query(this, startOfDay, now, listOf(pkg)).firstOrNull()
        BlockCopy.usageLine(label, usage?.foregroundMs, usage?.opens ?: 0, wholeApp)
      } catch (_: Exception) {
        null
      }
      if (line != null) runOnUiThread {
        if (!isFinishing && !isDestroyed && usageSlot === slot) {
          slot.addView(NativeUi.text(this, line, 13f, T.TEXT_MUTED, lineSpacing = 1.3f))
        }
      }
    }.start()
  }

  /** Abre o Dívida na rota de resolução (deep link `divida://resolver/<id>?acao=...`). */
  private fun resolve(link: String) {
    try {
      val view = Intent(Intent.ACTION_VIEW, Uri.parse(link))
        .setPackage(packageName)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      startActivity(view)
      finish()
    } catch (_: Exception) {
      // Link não resolveu (build antigo, sem a rota): cai na tela inicial do app.
      openDivida()
    }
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

  private fun buildLayout(copy: BlockCopy): View {
    val ui = NativeUi
    val pad = dp(DividaTheme.Space.S5)

    // Conteúdo rolável: selo, título, explicação e o cartão do caso (dívida, limite ou regra).
    val content = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
    val tone = if (copy.kind == BlockCopy.Kind.LIMIT) T.WARNING else T.DANGER
    val toneSoft = if (copy.kind == BlockCopy.Kind.LIMIT) T.WARNING_SOFT else T.DANGER_SOFT
    content.addView(badge(copy.kind, tone, toneSoft), LinearLayout.LayoutParams(dp(72), dp(72)))
    content.addView(ui.text(this, copy.kicker.uppercase(), 12f, tone, strong = true).apply {
      letterSpacing = 0.08f
      setPadding(0, dp(DividaTheme.Space.S5), 0, 0)
    })
    content.addView(ui.text(this, copy.title, 30f, T.TEXT, strong = true, lineSpacing = 1.05f).apply {
      setPadding(0, dp(DividaTheme.Space.S2), 0, 0)
    })
    content.addView(ui.text(this, copy.body, 16f, T.TEXT_MUTED, lineSpacing = 1.3f).apply {
      setPadding(0, dp(DividaTheme.Space.S3), 0, 0)
    })

    when (copy.kind) {
      BlockCopy.Kind.DEBT -> content.addView(debtCard(copy), cardParams(DividaTheme.Space.S6))
      BlockCopy.Kind.LIMIT -> content.addView(limitCard(copy), cardParams(DividaTheme.Space.S6))
      BlockCopy.Kind.RULE -> Unit
    }
    if (copy.tasks.isEmpty()) {
      // "Uso hoje": linha discreta, preenchida depois por loadUsageToday (UsageStats).
      val slot = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
      usageSlot = slot
      content.addView(slot, cardParams(DividaTheme.Space.S4))
    }

    val scroll = ScrollView(this).apply {
      isFillViewport = true
      isVerticalScrollBarEnabled = false
      addView(content, MATCH_PARENT, WRAP_CONTENT)
    }

    // Rodapé fixo, fora do scroll: as saídas sempre ficam à mão, mesmo com fonte grande.
    val footer = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(0, dp(DividaTheme.Space.S3), 0, 0)
    }
    footer.addView(ui.button(this, copy.primaryLabel, NativeUi.ButtonStyle.PRIMARY, minHeightDp = 56) { openDivida() },
      LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))
    footer.addView(ui.button(this, copy.secondaryLabel, NativeUi.ButtonStyle.GHOST) { leave() },
      LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { topMargin = dp(DividaTheme.Space.S2) })
    footer.addView(ui.text(this, copy.footer, 12f, T.TEXT_MUTED).apply {
      gravity = Gravity.CENTER
      setPadding(0, dp(DividaTheme.Space.S2), 0, 0)
    })

    val root = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      setBackgroundColor(T.BG)
      addView(scroll, LinearLayout.LayoutParams(MATCH_PARENT, 0, 1f))
      addView(footer, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))
    }
    ui.padForSystemBars(root, pad, dp(DividaTheme.Space.S10), pad, dp(DividaTheme.Space.S5))

    // Entrada suave (o sistema já zera a duração com "remover animações").
    content.alpha = 0f
    content.translationY = dp(DividaTheme.Space.S3).toFloat()
    content.animate().alpha(1f).translationY(0f).setDuration(DividaTheme.Duration.BASE.toLong()).start()
    return root
  }

  private fun cardParams(topDp: Int) =
    LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { topMargin = dp(topDp) }

  /** Selo redondo de 72dp: ícone na cor do caso sobre o tom suave (escudo ou relógio). */
  private fun badge(kind: BlockCopy.Kind, tone: Int, toneSoft: Int): ImageView = ImageView(this).apply {
    setImageResource(if (kind == BlockCopy.Kind.LIMIT) R.drawable.focus_guard_ic_clock else R.drawable.focus_guard_ic_shield)
    setColorFilter(tone)
    scaleType = ImageView.ScaleType.CENTER_INSIDE
    setPadding(dp(DividaTheme.Space.S5), dp(DividaTheme.Space.S5), dp(DividaTheme.Space.S5), dp(DividaTheme.Space.S5))
    background = GradientDrawable().apply {
      shape = GradientDrawable.OVAL
      setColor(toneSoft)
      setStroke(dp(1), tone and 0x00FFFFFF or 0x55000000)
    }
    importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
  }

  /** Cartão da dívida: contagem em destaque e uma linha por tarefa com Concluir (primário) e Arquivar. */
  private fun debtCard(copy: BlockCopy): LinearLayout {
    val ui = NativeUi
    val card = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(dp(DividaTheme.Space.S4), dp(DividaTheme.Space.S4), dp(DividaTheme.Space.S4), dp(DividaTheme.Space.S2))
      background = ui.rounded(this@BlockActivity, T.SURFACE, DividaTheme.Radius.MD, stroke = T.BORDER)
    }
    card.addView(ui.text(this, BlockCopy.debtCountText(copy.tasks.size), 13f, T.DANGER, strong = true))
    val shown = copy.tasks.take(MAX_TASKS)
    shown.forEachIndexed { i, task ->
      if (i > 0) {
        card.addView(View(this).apply { setBackgroundColor(T.BORDER) },
          LinearLayout.LayoutParams(MATCH_PARENT, dp(1)).apply { topMargin = dp(DividaTheme.Space.S3) })
      }
      card.addView(taskRow(task), LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply {
        topMargin = dp(DividaTheme.Space.S3)
      })
    }
    BlockCopy.moreText(copy.tasks.size, shown.size)?.let {
      card.addView(ui.text(this, it, 14f, T.TEXT_MUTED).apply { setPadding(0, dp(DividaTheme.Space.S3), 0, dp(DividaTheme.Space.S2)) })
    }
    if (copy.tasks.size <= MAX_TASKS) card.addView(View(this), LinearLayout.LayoutParams(MATCH_PARENT, dp(DividaTheme.Space.S2)))
    return card
  }

  private fun taskRow(task: BlockCopy.TaskLine): LinearLayout = LinearLayout(this).apply {
    val ui = NativeUi
    orientation = LinearLayout.VERTICAL
    addView(ui.text(this@BlockActivity, task.title, 17f, T.TEXT, strong = true))
    addView(ui.text(this@BlockActivity, task.late, 13f, T.DANGER).apply { setPadding(0, dp(DividaTheme.Space.S1), 0, 0) })
    val conclude = task.concludeLink
    val archive = task.archiveLink
    if (conclude != null && archive != null) {
      // Resolução na hora: cada botão abre o Dívida direto na rota da tarefa.
      val row = LinearLayout(this@BlockActivity).apply { orientation = LinearLayout.HORIZONTAL }
      row.addView(ui.button(this@BlockActivity, "Concluir", NativeUi.ButtonStyle.PRIMARY) { resolve(conclude) },
        LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
      row.addView(ui.button(this@BlockActivity, "Arquivar", NativeUi.ButtonStyle.SECONDARY) { resolve(archive) },
        LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f).apply { leftMargin = dp(DividaTheme.Space.S2) })
      addView(row, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { topMargin = dp(DividaTheme.Space.S3) })
    }
  }

  /** Cartão do limite estourado: "tempo usado de limite" e a barra cheia. */
  private fun limitCard(copy: BlockCopy): LinearLayout {
    val ui = NativeUi
    val card = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(dp(DividaTheme.Space.S4), dp(DividaTheme.Space.S4), dp(DividaTheme.Space.S4), dp(DividaTheme.Space.S4))
      background = ui.rounded(this@BlockActivity, T.SURFACE, DividaTheme.Radius.MD, stroke = T.BORDER)
    }
    card.addView(ui.text(this, "HOJE", 12f, T.TEXT_MUTED, strong = true).apply { letterSpacing = 0.08f })
    card.addView(ui.text(this, copy.limitSummary.orEmpty(), 32f, T.TEXT, strong = true, lineSpacing = 1.0f).apply {
      setPadding(0, dp(DividaTheme.Space.S1), 0, 0)
    })
    val fraction = copy.limitFraction
    val bar = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      weightSum = 1f
      background = ui.rounded(this@BlockActivity, T.SURFACE_SUNKEN, DividaTheme.Radius.FULL)
    }
    bar.addView(View(this).apply { background = ui.rounded(this@BlockActivity, T.WARNING, DividaTheme.Radius.FULL) },
      LinearLayout.LayoutParams(0, MATCH_PARENT, fraction))
    card.addView(bar, LinearLayout.LayoutParams(MATCH_PARENT, dp(8)).apply { topMargin = dp(DividaTheme.Space.S3) })
    card.addView(ui.text(this, "Volta amanhã", 13f, T.WARNING, strong = true).apply {
      setPadding(0, dp(DividaTheme.Space.S2), 0, 0)
    })
    return card
  }

  private fun dp(value: Int): Int = NativeUi.dp(this, value)

  companion object {
    const val EXTRA_REASON = "dev.pedro.divida.focusguard.REASON"
    const val EXTRA_IDS = "dev.pedro.divida.focusguard.IDS"
    const val EXTRA_TITLES = "dev.pedro.divida.focusguard.TITLES"
    const val EXTRA_DUE_AT = "dev.pedro.divida.focusguard.DUE_AT"
    const val EXTRA_PACKAGE = "dev.pedro.divida.focusguard.PACKAGE"
    const val EXTRA_LIMIT_LABEL = "dev.pedro.divida.focusguard.LIMIT_LABEL"
    const val EXTRA_LIMIT_MS = "dev.pedro.divida.focusguard.LIMIT_MS"
    const val EXTRA_LIMIT_USED_MS = "dev.pedro.divida.focusguard.LIMIT_USED_MS"
    private const val MAX_TASKS = 3
  }
}
