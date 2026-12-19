package dev.pedro.divida.focusguard.accessibility

// Onde fica a aba Início (o feed) de cada app, pra sair de Reels/Shorts sem
// fechar o app. Antes o serviço só apertava "voltar": o Instagram muitas vezes
// continuava nos Reels (ou reabria neles) e o bloqueio entrava em ciclo.
//
// Como as regras dos detectores, os ids são HIPÓTESES: conferir com capturas
// reais (docs/manutencao-accessibility.md). Se nada casar, o serviço volta a
// apertar "voltar".
object HomeTab {
  data class Targets(
    /** Ids completos ("pacote:id/nome"), na ordem de preferência. */
    val viewIds: List<String>,
    /** Rótulos aceitos (content-description ou texto), em minúsculas. */
    val labels: List<String>,
  )

  private val TARGETS = mapOf(
    "com.instagram.android" to Targets(
      viewIds = listOf("com.instagram.android:id/feed_tab"),
      labels = listOf("início", "home", "página inicial"),
    ),
    "com.google.android.youtube" to Targets(
      viewIds = emptyList(),
      labels = listOf("início", "home"),
    ),
  )

  fun targetsFor(packageName: String): Targets? = TARGETS[packageName]

  /** O nó é a aba Início deste app? (testável sem Android) */
  fun matches(packageName: String, node: ScreenNode): Boolean {
    val targets = TARGETS[packageName] ?: return false
    if (!node.visible) return false
    if (node.viewId != null && node.viewId in targets.viewIds) return true
    val label = node.label?.lowercase() ?: return false
    return label in targets.labels
  }
}
