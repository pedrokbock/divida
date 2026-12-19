package dev.pedro.divida.focusguard.accessibility

import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

// Testes JVM do localizador da aba Início (saída de Reels/Shorts sem fechar o app).
class HomeTabTest {
  private val ig = "com.instagram.android"
  private val yt = "com.google.android.youtube"

  @Test
  fun `acha a aba do feed do Instagram pelo id`() {
    assertTrue(HomeTab.matches(ig, ScreenNode(viewId = "com.instagram.android:id/feed_tab")))
  }

  @Test
  fun `acha a aba Início pelo rótulo, em português ou inglês`() {
    assertTrue(HomeTab.matches(ig, ScreenNode(contentDescription = "Início")))
    assertTrue(HomeTab.matches(ig, ScreenNode(contentDescription = "Home")))
    assertTrue(HomeTab.matches(yt, ScreenNode(text = "Início")))
  }

  @Test
  fun `não confunde a aba Reels nem um texto que só contém a palavra`() {
    assertFalse(HomeTab.matches(ig, ScreenNode(viewId = "com.instagram.android:id/clips_tab")))
    assertFalse(HomeTab.matches(ig, ScreenNode(text = "Início do vídeo")))
    assertFalse(HomeTab.matches(yt, ScreenNode(contentDescription = "Shorts")))
  }

  @Test
  fun `ignora nó invisível e app desconhecido`() {
    assertFalse(HomeTab.matches(ig, ScreenNode(contentDescription = "Início", visible = false)))
    assertFalse(HomeTab.matches("com.zhiliaoapp.musically", ScreenNode(contentDescription = "Início")))
    assertNull(HomeTab.targetsFor("com.zhiliaoapp.musically"))
  }
}
