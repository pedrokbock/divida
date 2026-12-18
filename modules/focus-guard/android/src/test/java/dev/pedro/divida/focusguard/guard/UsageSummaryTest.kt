package dev.pedro.divida.focusguard.guard

import dev.pedro.divida.focusguard.guard.UsageSummary.ACTIVITY_STOPPED
import dev.pedro.divida.focusguard.guard.UsageSummary.DEVICE_SHUTDOWN
import dev.pedro.divida.focusguard.guard.UsageSummary.PAUSED
import dev.pedro.divida.focusguard.guard.UsageSummary.RESUMED
import dev.pedro.divida.focusguard.guard.UsageSummary.SCREEN_NON_INTERACTIVE
import org.junit.Assert.assertEquals
import org.junit.Test

// Testes JVM (sem celular) da soma do tempo de tela por app.
class UsageSummaryTest {
  private val tiktok = "com.zhiliaoapp.musically"
  private val insta = "com.instagram.android"
  private val launcher = "com.sec.android.app.launcher"
  private val packages = listOf(tiktok, insta)

  private fun ev(pkg: String?, type: Int, at: Long) = UsageEventLite(pkg, type, at)

  private fun run(events: List<UsageEventLite>, begin: Long = 0L, end: Long = 100_000L) =
    UsageSummary.aggregate(events, begin, end, packages).associateBy { it.packageName }

  @Test
  fun `soma trechos e conta aberturas`() {
    val r = run(
      listOf(
        ev(tiktok, RESUMED, 1_000), ev(tiktok, PAUSED, 11_000),
        ev(launcher, RESUMED, 11_100), ev(launcher, PAUSED, 20_000),
        ev(tiktok, RESUMED, 20_000), ev(tiktok, PAUSED, 25_000),
      ),
    )
    assertEquals(15_000L, r.getValue(tiktok).foregroundMs)
    assertEquals(2, r.getValue(tiktok).opens)
    assertEquals(0L, r.getValue(insta).foregroundMs)
    assertEquals(0, r.getValue(insta).opens)
  }

  @Test
  fun `troca de tela dentro do app nao e nova abertura`() {
    val r = run(listOf(ev(insta, RESUMED, 0), ev(insta, PAUSED, 5_000), ev(insta, RESUMED, 5_300), ev(insta, ACTIVITY_STOPPED, 9_000)))
    assertEquals(8_700L, r.getValue(insta).foregroundMs)
    assertEquals(1, r.getValue(insta).opens)
  }

  @Test
  fun `abrir outro app encerra o trecho mesmo sem pausa registrada`() {
    val r = run(listOf(ev(tiktok, RESUMED, 0), ev(insta, RESUMED, 4_000), ev(insta, PAUSED, 6_000)))
    assertEquals(4_000L, r.getValue(tiktok).foregroundMs)
    assertEquals(2_000L, r.getValue(insta).foregroundMs)
  }

  @Test
  fun `tela desligada e desligamento encerram o trecho`() {
    val r = run(
      listOf(
        ev(tiktok, RESUMED, 0), ev(null, SCREEN_NON_INTERACTIVE, 3_000),
        ev(insta, RESUMED, 10_000), ev(null, DEVICE_SHUTDOWN, 12_000),
      ),
    )
    assertEquals(3_000L, r.getValue(tiktok).foregroundMs)
    assertEquals(2_000L, r.getValue(insta).foregroundMs)
  }

  @Test
  fun `app ainda aberto conta ate o fim do intervalo`() {
    val r = run(listOf(ev(tiktok, RESUMED, 90_000)))
    assertEquals(10_000L, r.getValue(tiktok).foregroundMs)
  }

  @Test
  fun `app que ja estava na frente no comeco conta desde o inicio`() {
    val r = run(listOf(ev(tiktok, PAUSED, 50_000), ev(insta, RESUMED, 60_000)), begin = 40_000L, end = 70_000L)
    assertEquals(10_000L, r.getValue(tiktok).foregroundMs)
    assertEquals(0, r.getValue(tiktok).opens)
    assertEquals(10_000L, r.getValue(insta).foregroundMs)
  }

  @Test
  fun `eventos depois do fim sao ignorados e trechos sao cortados no limite`() {
    val r = run(listOf(ev(tiktok, RESUMED, 95_000), ev(tiktok, PAUSED, 120_000)))
    assertEquals(5_000L, r.getValue(tiktok).foregroundMs)
  }

  @Test
  fun `sem eventos devolve zero para todos os pacotes pedidos`() {
    val r = UsageSummary.aggregate(emptyList(), 0, 10, listOf(tiktok, tiktok, insta))
    assertEquals(listOf(tiktok, insta), r.map { it.packageName })
    assertEquals(0L, r.sumOf { it.foregroundMs })
  }
}
