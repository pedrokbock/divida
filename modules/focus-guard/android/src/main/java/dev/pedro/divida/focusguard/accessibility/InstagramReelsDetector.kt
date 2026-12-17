package dev.pedro.divida.focusguard.accessibility

// Detecta a tela de Reels do Instagram.
//
// TODAS as regras abaixo são HIPÓTESES escritas sem olhar o celular. Precisam ser
// calibradas com os eventos `accessibility_seen` (roteiro em docs/spikes/2b-accessibility.md).
//
// Regra geral: em caso de dúvida, NÃO bloqueia. Feed, direct, stories e perfil
// nunca podem cair aqui.
//
// Como decide:
// - Sinal FORTE sozinho basta.
// - Sem sinal forte, precisa dos DOIS sinais médios ao mesmo tempo, e nenhum
//   marcador de feed ou direct visível.
object InstagramReelsDetector : ShortVideoDetector {
  override val packageName = "com.instagram.android"
  override val target = "instagram_reels"

  // H1 (forte): o visualizador de Reels em tela cheia. Internamente o Instagram chama
  // Reels de "clips", e o pager vertical costuma ter id começando com "clips_viewer".
  // Vale tanto pra aba Reels quanto pra um Reel aberto a partir do feed ou do direct.
  private const val VIEWER_PREFIX = "clips_viewer"

  // H2 (forte): a aba Reels da barra inferior, selecionada.
  private const val REELS_TAB_ID = "clips_tab"

  // H3 (médio): qualquer outro id "clips_*" visível (botões de curtir, autor etc.).
  // Sozinho não basta: um Reel pode aparecer no meio do feed com ids parecidos.
  private const val CLIPS_PREFIX = "clips_"

  // H4 (médio): um nó selecionado com rótulo "Reels" (a aba, pelo content-description),
  // desde que não seja a aba de Reels do PERFIL (a grade de miniaturas do perfil
  // não é o visualizador e não deve bloquear).
  private const val REELS_LABEL = "reels"

  // ATENÇÃO: no Instagram, ids com "reel" (ex.: "reel_viewer_*") são dos STORIES,
  // não dos Reels. Por isso "reel" não é sinal aqui.

  // H5 (veto do caminho médio): marcadores de feed e direct. Se aparecem e não há
  // sinal forte, a tela é feed ou direct, nunca Reels.
  private val FEED_OR_DIRECT_PREFIXES = listOf("row_feed", "direct_", "row_thread", "thread_", "inbox")

  override fun detect(nodes: List<ScreenNode>): Detection {
    val visible = nodes.filter { it.visible }
    val strong = mutableListOf<String>()
    var clipsId: String? = null
    var reelsLabel = false
    var feedOrDirect: String? = null

    for (node in visible) {
      val id = node.shortId
      if (id != null) {
        when {
          id.startsWith(VIEWER_PREFIX) -> strong += "id:$id"
          id == REELS_TAB_ID && node.selected -> strong += "aba:$id"
          id.startsWith(CLIPS_PREFIX) && id != REELS_TAB_ID -> if (clipsId == null) clipsId = id
        }
        if (feedOrDirect == null && FEED_OR_DIRECT_PREFIXES.any { id.startsWith(it) }) feedOrDirect = id
      }
      if (node.selected && node.label?.lowercase() == REELS_LABEL && id?.contains("profile") != true) {
        reelsLabel = true
      }
    }

    if (strong.isNotEmpty()) return Detection(true, strong.distinct())
    if (clipsId != null && reelsLabel && feedOrDirect == null) {
      return Detection(true, listOf("id:$clipsId", "rotulo:reels"))
    }
    return Detection.NONE
  }
}
