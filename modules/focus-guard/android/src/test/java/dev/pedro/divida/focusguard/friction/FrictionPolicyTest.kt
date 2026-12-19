package dev.pedro.divida.focusguard.friction

import dev.pedro.divida.focusguard.friction.FrictionPolicy.Decision
import dev.pedro.divida.focusguard.timeline.OverdueTask
import dev.pedro.divida.focusguard.timeline.TimelineEntry
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

// Testes JVM (sem celular) da decisão bloqueio / atrito / nada.
class FrictionPolicyTest {
  private val tiktok = "com.zhiliaoapp.musically"
  private val kwai = "com.kwai.video"
  private val instagram = "com.instagram.android"
  private val grace = 15 * 60_000L
  private val now = 1_765_951_140_000L

  private val free = TimelineEntry(
    at = 0L,
    blockedPackages = emptyList(),
    blockedContent = emptyList(),
    overdue = emptyList(),
    watchedPackages = listOf(tiktok, kwai),
  )
  private val debt = free.copy(
    blockedPackages = listOf(tiktok, kwai),
    blockedContent = listOf("instagram_reels"),
    overdue = listOf(OverdueTask("t1", "Relatório", now - 1)),
  )

  private fun decide(entry: TimelineEntry?, pkg: String, releasedAt: Long? = null) =
    FrictionPolicy.decide(entry, pkg, releasedAt, now, grace)

  @Test
  fun `sem dividas, app vigiado nunca liberado mostra atrito`() {
    assertEquals(Decision.FRICTION, decide(free, tiktok))
    assertEquals(Decision.FRICTION, decide(free, kwai))
  }

  @Test
  fun `app fora da lista nao faz nada`() {
    assertEquals(Decision.NONE, decide(free, instagram))
    assertEquals(Decision.NONE, decide(debt, instagram))
  }

  @Test
  fun `com divida o bloqueio tem prioridade, mesmo liberado pelo atrito`() {
    assertEquals(Decision.BLOCK, decide(debt, tiktok))
    assertEquals(Decision.BLOCK, decide(debt, tiktok, releasedAt = now - 1_000L))
  }

  @Test
  fun `falha aberta sem entrada valida`() {
    assertEquals(Decision.NONE, decide(null, tiktok))
  }

  @Test
  fun `snapshot antigo sem watchedPackages nao mostra atrito`() {
    val old = free.copy(watchedPackages = emptyList())
    assertEquals(Decision.NONE, decide(old, tiktok))
  }

  @Test
  fun `liberacao vale pelo grace e depois pergunta de novo`() {
    assertEquals(Decision.NONE, decide(free, tiktok, releasedAt = now))
    assertEquals(Decision.NONE, decide(free, tiktok, releasedAt = now - grace + 1))
    assertEquals(Decision.FRICTION, decide(free, tiktok, releasedAt = now - grace))
    assertEquals(Decision.FRICTION, decide(free, tiktok, releasedAt = now - 2 * grace))
  }

  @Test
  fun `relogio que voltou invalida a liberacao`() {
    assertFalse(FrictionPolicy.isReleased(now + 1, now, grace))
    assertEquals(Decision.FRICTION, decide(free, tiktok, releasedAt = now + 60_000L))
  }

  @Test
  fun `grace zero sempre pergunta`() {
    assertFalse(FrictionPolicy.isReleased(now, now, 0L))
    assertTrue(FrictionPolicy.isReleased(now, now, 1L))
  }

  @Test
  fun `motivo limpo, cortado e vazio vira null`() {
    assertNull(FrictionPolicy.cleanReason(null))
    assertNull(FrictionPolicy.cleanReason("   "))
    assertEquals("responder a Ana", FrictionPolicy.cleanReason("  responder a Ana \n"))
    assertEquals(FrictionPolicy.MAX_REASON_LENGTH, FrictionPolicy.cleanReason("x".repeat(500))!!.length)
  }

  @Test
  fun `nome do app conhecido e generico`() {
    assertEquals("o TikTok", FrictionPolicy.appName(tiktok))
    assertEquals("o Kwai", FrictionPolicy.appName(kwai))
    assertEquals("este app", FrictionPolicy.appName("x.y"))
  }
}
