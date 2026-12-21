package dev.pedro.divida.focusguard.guard

import dev.pedro.divida.focusguard.timeline.LimitApp
import dev.pedro.divida.focusguard.timeline.TimeLimit
import dev.pedro.divida.focusguard.timeline.TimelineEntry
import java.util.TimeZone
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test

// Testes JVM (sem celular) da conta do limite de tempo por dia (ADR 0017).
class TimeLimitPolicyTest {
  private val min = 60_000L
  private val insta = "com.instagram.android"
  private val reels = TimeLimit("app:$insta", "Instagram", 10 * min, listOf(LimitApp(insta, "instagram_reels")))
  private val games = TimeLimit("cat:game", "Jogos", 60 * min, listOf(LimitApp("a.jogo"), LimitApp("b.jogo")))
  private val base = TimelineEntry(
    at = 0L,
    blockedPackages = listOf("x.sempre"),
    blockedContent = emptyList(),
    overdue = emptyList(),
    timeLimits = listOf(reels, games),
  )

  @Test
  fun `abaixo do limite nao estoura e a entrada continua a mesma`() {
    val hits = TimeLimitPolicy.hits(base.timeLimits, mapOf(insta to 9 * min + 59_000L))
    assertTrue(hits.isEmpty())
    assertSame(base, TimeLimitPolicy.apply(base, hits))
  }

  @Test
  fun `chegar exatamente no limite estoura`() {
    val hits = TimeLimitPolicy.hits(base.timeLimits, mapOf(insta to 10 * min))
    assertEquals(listOf("app:$insta"), hits.map { it.id })
    assertEquals(10 * min, hits.single().usedMs)
  }

  @Test
  fun `limite de categoria soma os apps dela`() {
    val usage = mapOf("a.jogo" to 40 * min, "b.jogo" to 20 * min, insta to 1 * min)
    val hits = TimeLimitPolicy.hits(base.timeLimits, usage)
    assertEquals(listOf("cat:game"), hits.map { it.id })
    assertEquals(60 * min, hits.single().usedMs)
  }

  @Test
  fun `app sem dado de uso conta zero`() {
    assertTrue(TimeLimitPolicy.hits(base.timeLimits, emptyMap()).isEmpty())
  }

  @Test
  fun `estourar soma o app inteiro ou o conteudo ao bloqueio sem repetir`() {
    val hits = TimeLimitPolicy.hits(base.timeLimits, mapOf(insta to 11 * min, "a.jogo" to 61 * min))
    val entry = TimeLimitPolicy.apply(base, hits)
    assertEquals(listOf("x.sempre", "a.jogo", "b.jogo"), entry.blockedPackages)
    assertEquals(listOf("instagram_reels"), entry.blockedContent)
    assertEquals(2, entry.limitHits.size)
    // Aplicar de novo não duplica.
    assertEquals(entry.blockedPackages, TimeLimitPolicy.apply(entry, hits).blockedPackages)
  }

  @Test
  fun `hitFor acha o limite do app inteiro ou do conteudo`() {
    val entry = TimeLimitPolicy.apply(base, TimeLimitPolicy.hits(base.timeLimits, mapOf(insta to 11 * min, "a.jogo" to 61 * min)))
    assertEquals("cat:game", TimeLimitPolicy.hitFor(entry, "a.jogo")?.id)
    assertEquals("app:$insta", TimeLimitPolicy.hitFor(entry, insta, "instagram_reels")?.id)
    assertNull(TimeLimitPolicy.hitFor(entry, insta))
    assertNull(TimeLimitPolicy.hitFor(entry, "c.outro"))
  }

  @Test
  fun `touches e packagesOf olham so os apps dos limites`() {
    assertTrue(TimeLimitPolicy.touches(base.timeLimits, "b.jogo"))
    assertFalse(TimeLimitPolicy.touches(base.timeLimits, "c.outro"))
    assertEquals(setOf(insta, "a.jogo", "b.jogo"), TimeLimitPolicy.packagesOf(base.timeLimits))
  }

  @Test
  fun `o dia comeca a meia-noite do fuso e vira no dia seguinte`() {
    val sp = TimeZone.getTimeZone("America/Sao_Paulo")
    val day = 24 * 60 * min
    // 20/12/2026 13:00 em Brasilia = 16:00 UTC; meia-noite local = 03:00 UTC.
    val noon = 1_797_782_400_000L // 2026-12-20T16:00:00Z
    val start = TimeLimitPolicy.startOfDay(noon, sp)
    assertEquals(noon - 13 * 60 * min, start)
    // Um minuto depois da meia-noite, o dia é o seguinte e o uso zera.
    assertEquals(start + day, TimeLimitPolicy.startOfDay(start + day + min, sp))
  }

  @Test
  fun `aviso sai 5 min antes, so uma vez, e nao sai depois de estourar`() {
    val limits = listOf(games)
    assertTrue(TimeLimitPolicy.dueWarnings(limits, mapOf("a.jogo" to 54 * min), emptySet()).isEmpty())
    val due = TimeLimitPolicy.dueWarnings(limits, mapOf("a.jogo" to 55 * min), emptySet())
    assertEquals(listOf("cat:game"), due.map { it.id })
    assertEquals(5 * min, due.single().leftMs)
    assertTrue(TimeLimitPolicy.dueWarnings(limits, mapOf("a.jogo" to 56 * min), setOf("cat:game")).isEmpty())
    assertTrue(TimeLimitPolicy.dueWarnings(limits, mapOf("a.jogo" to 60 * min), emptySet()).isEmpty())
  }

  @Test
  fun `limite curto avisa na metade`() {
    assertEquals(5 * min, TimeLimitPolicy.warnAtMs(10 * min))
    assertEquals(30_000L, TimeLimitPolicy.warnAtMs(min))
    assertEquals(25 * min, TimeLimitPolicy.warnAtMs(30 * min))
  }

  @Test
  fun `texto do aviso arredonda os minutos pra cima`() {
    val w = dev.pedro.divida.focusguard.timeline.LimitWarning("x", "Instagram", 30 * min, 25 * min + 1_000L)
    assertEquals("Instagram: faltam 5 min do limite de hoje (30 min).", TimeLimitPolicy.warningText(w))
  }
}
