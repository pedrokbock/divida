package dev.pedro.divida.focusguard.accessibility

// Detecta a tela de Reels do Instagram.
//
// As regras ainda são HIPÓTESES: os casos de teste ficam em
// src/test/resources/screens/ (como manter: docs/manutencao-accessibility.md) e
// devem ir sendo trocados por capturas reais do celular.
//
// Regra geral: em caso de dúvida, NÃO bloqueia. Feed, direct, stories, perfil e
// explorar nunca podem cair aqui.
//
// Como decide:
// - Sinal FORTE sozinho basta.
// - Sem sinal forte, precisa dos DOIS sinais médios ao mesmo tempo, e nenhum
//   marcador de outra tela (feed, direct, perfil, busca) visível.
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
  // Ids de grade, miniatura, prévia e resultado de busca não contam: são a grade do
  // perfil, do explorar e a bolha de Reel no direct, que não tocam em tela cheia.
  private const val CLIPS_PREFIX = "clips_"
  private val CLIPS_NOT_PLAYER = listOf("thumbnail", "grid", "preview", "result")

  // H4 (médio): um nó selecionado com rótulo "Reels" (a aba, pelo content-description),
  // desde que não seja a aba de Reels do PERFIL (a grade de miniaturas do perfil
  // não é o visualizador e não deve bloquear).
  private const val REELS_LABEL = "reels"

  // ATENÇÃO: no Instagram, ids com "reel" (ex.: "reel_viewer_*") são dos STORIES,
  // não dos Reels. Por isso "reel" não é sinal aqui.

  // H5 (veto do caminho médio): marcadores de feed, direct, perfil e busca. Se
  // aparecem e não há sinal forte, a tela é uma dessas, nunca Reels.
  // Ficam de fora os ids da barra inferior ("*_tab", "tab_*"), que aparecem em quase
  // toda tela, inclusive na de Reels (com "direct_tab" nas versões novas), e os de
  // compartilhar ("direct_share_button" é botão do próprio Reel).
  private val OTHER_SCREEN_PREFIXES = listOf(
    "row_feed", "feed_", "direct_", "row_thread", "thread_", "inbox", "row_inbox", "message_",
    "profile_", "row_profile", "action_bar_search", "search_", "explore_"
  )

  override fun detect(nodes: List<ScreenNode>): Detection {
    val visible = nodes.filter { it.visible }
    val strong = mutableListOf<String>()
    var clipsId: String? = null
    var reelsLabel = false
    var otherScreen: String? = null

    for (node in visible) {
      val id = node.shortId
      if (id != null) {
        when {
          id.startsWith(VIEWER_PREFIX) -> strong += "id:$id"
          id == REELS_TAB_ID && node.selected -> strong += "aba:$id"
          id.startsWith(CLIPS_PREFIX) && id != REELS_TAB_ID && CLIPS_NOT_PLAYER.none { id.contains(it) } ->
            if (clipsId == null) clipsId = id
        }
        if (otherScreen == null && isOtherScreenMarker(id)) otherScreen = id
      }
      if (node.selected && node.label?.lowercase() == REELS_LABEL && id?.contains("profile") != true) {
        reelsLabel = true
      }
    }

    if (strong.isNotEmpty()) return Detection(true, strong.distinct())
    if (clipsId != null && reelsLabel && otherScreen == null) {
      return Detection(true, listOf("id:$clipsId", "rotulo:reels"))
    }
    // Ambígua: rótulo "Reels" selecionado, nenhum marcador de outra tela, mas sem
    // id de Reel que confirme. Típico de quando o Instagram troca os ids.
    if (reelsLabel && otherScreen == null) return Detection(false, listOf("rotulo:reels"), ambiguous = true)
    return Detection.NONE
  }

  private fun isOtherScreenMarker(id: String): Boolean {
    if (id.endsWith("_tab") || id.startsWith("tab_") || id.contains("share")) return false
    return OTHER_SCREEN_PREFIXES.any { id.startsWith(it) }
  }
}
