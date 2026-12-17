package dev.pedro.divida.focusguard.accessibility

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

// Testes dos detectores com telas montadas à mão. As telas seguem as HIPÓTESES de
// ids; quando a calibração no celular trouxer os ids reais, trocar por resumos
// copiados dos eventos `accessibility_seen`.
class DetectorsTest {
  private fun ig(id: String, selected: Boolean = false, desc: String? = null, visible: Boolean = true) =
    ScreenNode(viewId = "com.instagram.android:id/$id", contentDescription = desc, selected = selected, visible = visible)

  private fun yt(id: String, selected: Boolean = false, desc: String? = null, visible: Boolean = true) =
    ScreenNode(viewId = "com.google.android.youtube:id/$id", contentDescription = desc, selected = selected, visible = visible)

  private fun label(desc: String, selected: Boolean = false) =
    ScreenNode(contentDescription = desc, selected = selected)

  // Barra inferior do Instagram, com a aba indicada selecionada.
  private fun igTabs(selectedTab: String) = listOf(
    ig("feed_tab", selected = selectedTab == "feed_tab", desc = "Página inicial"),
    ig("search_tab", selected = selectedTab == "search_tab", desc = "Pesquisar e explorar"),
    ig("clips_tab", selected = selectedTab == "clips_tab", desc = "Reels"),
    ig("profile_tab", selected = selectedTab == "profile_tab", desc = "Perfil")
  )

  // ---------- Instagram ----------

  @Test fun instagram_abaReelsComVisualizador_detecta() {
    val nodes = igTabs("clips_tab") + listOf(ig("clips_viewer_view_pager"), ig("clips_ufi_component"))
    val d = InstagramReelsDetector.detect(nodes)
    assertTrue(d.detected)
    assertTrue(d.signals.contains("id:clips_viewer_view_pager"))
  }

  @Test fun instagram_abaReelsSelecionadaSozinha_detecta() {
    assertTrue(InstagramReelsDetector.detect(igTabs("clips_tab")).detected)
  }

  @Test fun instagram_reelAbertoPeloDirect_detecta() {
    // Visualizador em tela cheia por cima do direct: é Reel, bloqueia (decisão do spike).
    val nodes = listOf(ig("direct_thread_header", visible = false), ig("clips_viewer_view_pager"))
    assertTrue(InstagramReelsDetector.detect(nodes).detected)
  }

  @Test fun instagram_feed_naoDetecta() {
    val nodes = igTabs("feed_tab") + listOf(ig("row_feed_photo_profile_name"), ig("row_feed_button_like"))
    assertFalse(InstagramReelsDetector.detect(nodes).detected)
  }

  @Test fun instagram_reelNoMeioDoFeed_naoDetecta() {
    // Um Reel que toca dentro do feed pode ter ids "clips_*", mas a aba é a do feed.
    val nodes = igTabs("feed_tab") + listOf(ig("row_feed_photo_profile_name"), ig("clips_media_component"))
    assertFalse(InstagramReelsDetector.detect(nodes).detected)
  }

  @Test fun instagram_direct_naoDetecta() {
    val nodes = listOf(ig("direct_thread_header"), ig("row_thread_composer_edittext"), ig("action_bar_title"))
    assertFalse(InstagramReelsDetector.detect(nodes).detected)
  }

  @Test fun instagram_stories_naoDetecta() {
    // No Instagram, "reel_viewer" é o visualizador de STORIES, não de Reels.
    val nodes = listOf(ig("reel_viewer_container"), ig("reel_viewer_media_container"))
    assertFalse(InstagramReelsDetector.detect(nodes).detected)
  }

  @Test fun instagram_abaReelsDoPerfil_naoDetecta() {
    val nodes = igTabs("profile_tab") + listOf(ig("profile_tab_reels", selected = true, desc = "Reels"))
    assertFalse(InstagramReelsDetector.detect(nodes).detected)
  }

  @Test fun instagram_visualizadorInvisivel_naoDetecta() {
    // Página de pager fora da tela não conta.
    val nodes = igTabs("feed_tab") + listOf(ig("clips_viewer_view_pager", visible = false))
    assertFalse(InstagramReelsDetector.detect(nodes).detected)
  }

  @Test fun instagram_sinaisMedios_juntos_detecta() {
    // Sem id forte, mas com rótulo "Reels" selecionado e um id "clips_*".
    val nodes = listOf(label("Reels", selected = true), ig("clips_author_username"))
    assertTrue(InstagramReelsDetector.detect(nodes).detected)
  }

  @Test fun instagram_sinaisMediosComFeedVisivel_naoDetecta() {
    val nodes = listOf(label("Reels", selected = true), ig("clips_author_username"), ig("row_feed_button_like"))
    assertFalse(InstagramReelsDetector.detect(nodes).detected)
  }

  @Test fun instagram_umSinalMedioSo_naoDetecta() {
    assertFalse(InstagramReelsDetector.detect(listOf(ig("clips_author_username"))).detected)
    assertFalse(InstagramReelsDetector.detect(listOf(label("Reels", selected = true))).detected)
  }

  @Test fun instagram_telaVazia_naoDetecta() {
    assertFalse(InstagramReelsDetector.detect(emptyList()).detected)
  }

  // ---------- YouTube ----------

  private fun ytTabs(selected: String) = listOf(
    label("Início", selected = selected == "Início"),
    label("Shorts", selected = selected == "Shorts"),
    label("Inscrições", selected = selected == "Inscrições"),
    label("Você", selected = selected == "Você")
  )

  @Test fun youtube_playerDeShorts_detecta() {
    val nodes = ytTabs("Shorts") + listOf(yt("reel_player_page_container"), yt("reel_recycler"))
    val d = YoutubeShortsDetector.detect(nodes)
    assertTrue(d.detected)
    assertTrue(d.signals.contains("id:reel_player_page_container"))
  }

  @Test fun youtube_shortAbertoPelaInicial_detecta() {
    // Short aberto pela prateleira: a barra inferior some, mas o player aparece.
    assertTrue(YoutubeShortsDetector.detect(listOf(yt("reel_watch_player"))).detected)
  }

  @Test fun youtube_inicialComPrateleiraDeShorts_naoDetecta() {
    val nodes = ytTabs("Início") + listOf(yt("reel_shelf_header"), yt("reel_item_thumbnail"), yt("results"))
    assertFalse(YoutubeShortsDetector.detect(nodes).detected)
  }

  @Test fun youtube_videoNormal_naoDetecta() {
    val nodes = listOf(yt("watch_player"), yt("player_view"), yt("video_title"), yt("watch_list"))
    assertFalse(YoutubeShortsDetector.detect(nodes).detected)
  }

  @Test fun youtube_sinaisMedios_juntos_detecta() {
    val nodes = ytTabs("Shorts") + listOf(yt("shorts_like_button"))
    assertTrue(YoutubeShortsDetector.detect(nodes).detected)
  }

  @Test fun youtube_sinaisMediosComPlayerNormal_naoDetecta() {
    val nodes = ytTabs("Shorts") + listOf(yt("shorts_like_button"), yt("watch_player"))
    assertFalse(YoutubeShortsDetector.detect(nodes).detected)
  }

  @Test fun youtube_abaShortsSemId_naoDetecta() {
    // Só o rótulo selecionado não basta (em caso de dúvida, não bloqueia).
    assertFalse(YoutubeShortsDetector.detect(ytTabs("Shorts")).detected)
  }

  @Test fun youtube_playerInvisivel_naoDetecta() {
    val nodes = ytTabs("Início") + listOf(yt("reel_player_page_container", visible = false))
    assertFalse(YoutubeShortsDetector.detect(nodes).detected)
  }

  // ---------- Resumo e limite de frequência ----------

  @Test fun resumo_deduplicaIgnoraInvisivelEMarcaSelecionado() {
    val nodes = listOf(
      ig("clips_tab", selected = true, desc = "Reels"),
      ig("clips_tab", selected = true, desc = "Reels"),
      ig("feed_tab", visible = false),
      ScreenNode(text = "mensagem privada"), // texto não entra
      label("Curtir")
    )
    assertEquals("clips_tab[Reels]* | [Curtir]", ScreenSummary.build(nodes))
  }

  @Test fun resumo_respeitaTamanhoMaximo() {
    val nodes = (1..200).map { ig("botao_numero_$it") }
    val summary = ScreenSummary.build(nodes, maxChars = 100)
    assertTrue(summary.length <= 104)
    assertTrue(summary.endsWith("…"))
  }

  @Test fun resumo_cortaRotuloLongo() {
    val summary = ScreenSummary.build(listOf(label("a".repeat(100))))
    assertEquals("[" + "a".repeat(30) + "…]", summary)
  }

  @Test fun throttle_limitaPorChave() {
    val t = Throttle(3000)
    assertTrue(t.tryAcquire("ig", 0))
    assertFalse(t.tryAcquire("ig", 2999))
    assertTrue(t.tryAcquire("yt", 2999))
    assertTrue(t.tryAcquire("ig", 3000))
  }
}
