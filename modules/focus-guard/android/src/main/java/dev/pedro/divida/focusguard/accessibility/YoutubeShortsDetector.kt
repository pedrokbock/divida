package dev.pedro.divida.focusguard.accessibility

// Detecta o player de Shorts do YouTube.
//
// TODAS as regras abaixo são HIPÓTESES escritas sem olhar o celular. Precisam ser
// calibradas com os eventos `accessibility_seen` (roteiro em docs/spikes/2b-accessibility.md).
//
// Regra geral: em caso de dúvida, NÃO bloqueia. A página inicial (mesmo com a
// prateleira de Shorts), a busca e os vídeos normais nunca podem cair aqui.
//
// Como decide:
// - Sinal FORTE sozinho basta.
// - Sem sinal forte, precisa dos DOIS sinais médios ao mesmo tempo, e o player de
//   vídeo normal não pode estar visível.
object YoutubeShortsDetector : ShortVideoDetector {
  override val packageName = "com.google.android.youtube"
  override val target = "youtube_shorts"

  // H1 (forte): o player de Shorts. O YouTube chama Shorts de "reel" por dentro;
  // ids prováveis: "reel_player_page_container", "reel_watch_player", "reel_recycler".
  private val STRONG_PREFIXES = listOf("reel_player", "reel_watch", "reel_recycler", "shorts_player")

  // H2 (médio): outro id com "reel" ou "shorts" visível (overlay, botões do Short).
  // Ids de prateleira e miniatura ficam de fora: aparecem na página inicial
  // ("lockup" é o cartão de Short da prateleira nas versões novas).
  private val WEAK_PARTS = listOf("reel", "shorts")
  private val SHELF_PARTS = listOf("shelf", "thumbnail", "carousel", "lockup")

  // H3 (médio): um nó selecionado com rótulo "Shorts" (a aba da barra inferior).
  private const val SHORTS_LABEL = "shorts"

  // H4 (veto do caminho médio): o player de vídeo normal.
  private val NORMAL_PLAYER_IDS = setOf("watch_player", "player_view")

  override fun detect(nodes: List<ScreenNode>): Detection {
    val visible = nodes.filter { it.visible }
    val strong = mutableListOf<String>()
    var weakId: String? = null
    var shortsLabel = false
    var normalPlayer = false

    for (node in visible) {
      val id = node.shortId
      if (id != null) {
        when {
          STRONG_PREFIXES.any { id.startsWith(it) } -> strong += "id:$id"
          WEAK_PARTS.any { id.contains(it) } && SHELF_PARTS.none { id.contains(it) } ->
            if (weakId == null) weakId = id
        }
        if (id in NORMAL_PLAYER_IDS) normalPlayer = true
      }
      if (node.selected && node.label?.lowercase() == SHORTS_LABEL) shortsLabel = true
    }

    if (strong.isNotEmpty()) return Detection(true, strong.distinct())
    if (weakId != null && shortsLabel && !normalPlayer) {
      return Detection(true, listOf("id:$weakId", "rotulo:shorts"))
    }
    // Ambígua: aba Shorts selecionada sem nenhum id de Short e sem player normal.
    // Não bloqueia (dúvida), mas conta em `accessibility_stats`: é o sinal típico
    // de que o YouTube tirou os ids do player.
    if (shortsLabel && !normalPlayer) return Detection(false, listOf("rotulo:shorts"), ambiguous = true)
    return Detection.NONE
  }
}
