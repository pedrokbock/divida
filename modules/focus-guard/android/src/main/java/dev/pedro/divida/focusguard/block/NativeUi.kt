package dev.pedro.divida.focusguard.block

import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.os.Build
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.WindowInsets
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.widget.LinearLayout
import android.widget.TextView
import dev.pedro.divida.focusguard.theme.DividaTheme

/**
 * Peças visuais comuns às telas nativas do focus-guard (bloqueio e atrito):
 * tudo em dp/sp e com as cores de [DividaTheme] (gerado de tokens.json), sem
 * hex solto. Views em código, sem Compose nem dependência nova.
 */
internal object NativeUi {
  val T = DividaTheme.Dark

  /** Estilos de botão. Altura mínima 48dp em todos (alvo de toque). */
  enum class ButtonStyle { PRIMARY, SECONDARY, GHOST, DISABLED }

  fun dp(context: Context, value: Int): Int = (value * context.resources.displayMetrics.density).toInt()

  fun rounded(context: Context, color: Int, radiusDp: Int, stroke: Int? = null): GradientDrawable =
    GradientDrawable().apply {
      setColor(color)
      cornerRadius = dp(context, radiusDp).toFloat()
      if (stroke != null) setStroke(dp(context, 1), stroke)
    }

  /** Fundo com ondulação ao toque (estado pressionado) por cima de [base]. */
  fun withRipple(base: GradientDrawable, rippleColor: Int): RippleDrawable {
    val mask = GradientDrawable().apply {
      setColor(Color.WHITE)
      cornerRadius = base.cornerRadius
    }
    return RippleDrawable(ColorStateList.valueOf(rippleColor), base, mask)
  }

  /** Negrito do sistema (peso 700 no Android 9+, bold clássico antes). */
  fun bold(): Typeface =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) Typeface.create(Typeface.DEFAULT, 700, false)
    else Typeface.create(Typeface.DEFAULT, Typeface.BOLD)

  fun text(
    context: Context,
    value: String,
    sizeSp: Float,
    color: Int,
    strong: Boolean = false,
    lineSpacing: Float = 1.25f,
  ): TextView = TextView(context).apply {
    text = value
    setTextColor(color)
    setTextSize(TypedValue.COMPLEX_UNIT_SP, sizeSp)
    typeface = if (strong) bold() else Typeface.DEFAULT
    setLineSpacing(0f, lineSpacing)
    layoutParams = LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT)
  }

  /** Botão como TextView com raio, ondulação e altura mínima em dp (cresce com a fonte). */
  fun button(
    context: Context,
    label: String,
    style: ButtonStyle,
    minHeightDp: Int = 48,
    onClick: () -> Unit,
  ): TextView = TextView(context).apply {
    text = label
    gravity = Gravity.CENTER
    setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
    minimumHeight = dp(context, minHeightDp)
    setPadding(dp(context, 16), dp(context, 10), dp(context, 16), dp(context, 10))
    isClickable = true
    isFocusable = true
    contentDescription = label
    setOnClickListener { onClick() }
    applyStyle(this, style)
  }

  /** Aplica (ou troca) o visual do botão; usado também pra ligar/desligar "Seguir". */
  fun applyStyle(view: TextView, style: ButtonStyle) {
    val c = view.context
    val radius = DividaTheme.Radius.MD
    view.typeface = bold()
    when (style) {
      ButtonStyle.PRIMARY -> {
        view.setTextColor(T.ON_PRIMARY)
        view.background = withRipple(rounded(c, T.PRIMARY, radius), 0x33000000)
      }
      ButtonStyle.SECONDARY -> {
        view.setTextColor(T.TEXT)
        view.background = withRipple(rounded(c, Color.TRANSPARENT, radius, stroke = T.BORDER_STRONG), 0x22FFFFFF)
      }
      ButtonStyle.GHOST -> {
        view.setTextColor(T.TEXT_MUTED)
        view.background = withRipple(rounded(c, Color.TRANSPARENT, radius), 0x22FFFFFF)
      }
      ButtonStyle.DISABLED -> {
        view.setTextColor(T.TEXT_FAINT)
        view.background = rounded(c, T.SURFACE_RAISED, radius)
      }
    }
    view.isEnabled = style != ButtonStyle.DISABLED
  }

  /**
   * Soma as áreas de sistema (barra de status/navegação, recorte) ao padding da
   * [view], pra a tela não ficar atrás delas em edge-to-edge (Android 15+).
   */
  fun padForSystemBars(view: View, left: Int, top: Int, right: Int, bottom: Int) {
    view.setPadding(left, top, right, bottom)
    view.setOnApplyWindowInsetsListener { v, insets ->
      val (l, t, r, b) = systemInsets(insets)
      v.setPadding(left + l, top + t, right + r, bottom + b)
      insets
    }
    view.requestApplyInsets()
  }

  private fun systemInsets(insets: WindowInsets): List<Int> =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      val i = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout())
      listOf(i.left, i.top, i.right, i.bottom)
    } else {
      @Suppress("DEPRECATION")
      listOf(insets.systemWindowInsetLeft, insets.systemWindowInsetTop, insets.systemWindowInsetRight, insets.systemWindowInsetBottom)
    }
}
