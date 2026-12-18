package dev.pedro.divida.focusguard.health

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

// Testes JVM (sem celular) da lógica pura da saúde do bloqueio.
class HealthLogicTest {
  private val hour = 60 * 60 * 1000L
  private val t0 = ClockMark(wall = 1_765_929_600_000L, elapsed = 10 * hour, boot = 5)

  // ---------- OffWindows ----------

  @Test
  fun `mesmo boot usa o relogio monotonico, nao o de parede`() {
    // Relógio de parede atrasado 5 h no meio: a duração continua 3 h.
    val now = ClockMark(wall = t0.wall - 2 * hour, elapsed = t0.elapsed + 3 * hour, boot = 5)
    val w = OffWindows.compute(t0, now)
    assertEquals(3 * hour, w.offMs)
    assertEquals(t0.wall, w.from)
    assertFalse(w.rebooted)
  }

  @Test
  fun `reinicio conta so desde o boot atual`() {
    val now = ClockMark(wall = t0.wall + 10 * hour, elapsed = 30 * 60 * 1000L, boot = 6)
    val w = OffWindows.compute(t0, now)
    assertEquals(30 * 60 * 1000L, w.offMs)
    assertEquals(now.wall - now.elapsed, w.from)
    assertTrue(w.rebooted)
  }

  @Test
  fun `sem contador de boot, elapsed menor indica reinicio`() {
    val since = t0.copy(boot = -1)
    val now = ClockMark(wall = t0.wall + hour, elapsed = 1000L, boot = -1)
    assertTrue(OffWindows.compute(since, now).rebooted)
    val same = ClockMark(wall = t0.wall + hour, elapsed = t0.elapsed + hour, boot = -1)
    assertEquals(hour, OffWindows.compute(since, same).offMs)
  }

  // ---------- ScreenTime ----------

  @Test
  fun `soma tela ligada usando o estado anterior a janela`() {
    val events = listOf(
      ScreenTime.Event(0, true), // ligou antes da janela
      ScreenTime.Event(150, false),
      ScreenTime.Event(300, true),
    )
    // Janela [100, 400]: ligada 100..150 e 300..400.
    assertEquals(150L, ScreenTime.interactiveMs(events, 100, 400))
  }

  @Test
  fun `sem evento antes, o primeiro evento define o estado inicial`() {
    val events = listOf(ScreenTime.Event(200, false))
    assertEquals(100L, ScreenTime.interactiveMs(events, 100, 400))
    assertEquals(200L, ScreenTime.interactiveMs(listOf(ScreenTime.Event(200, true)), 100, 400))
  }

  @Test
  fun `sem nenhum evento devolve desconhecido`() {
    assertNull(ScreenTime.interactiveMs(emptyList(), 100, 400))
    assertEquals(0L, ScreenTime.interactiveMs(emptyList(), 400, 100))
  }

  // ---------- HealthState ----------

  @Test
  fun `abrir causa registra e notifica uma vez so`() {
    val first = HealthState().markOff(OffCause.PERMISSION_USAGE, t0, notify = true)
    assertTrue(first.opened)
    assertTrue(first.notify)
    val again = first.state.markOff(OffCause.PERMISSION_USAGE, t0.copy(wall = t0.wall + hour), notify = true)
    assertFalse(again.opened)
    assertFalse(again.notify)
    // Mantém o início original.
    assertEquals(t0, again.state.open.getValue(OffCause.PERMISSION_USAGE).since)
  }

  @Test
  fun `causa aberta sem notificar pode ser promovida`() {
    val silent = HealthState().markOff(OffCause.SERVICE_DEAD, t0, notify = false)
    assertFalse(silent.notify)
    val loud = silent.state.markOff(OffCause.SERVICE_DEAD, t0, notify = true)
    assertFalse(loud.opened)
    assertTrue(loud.notify)
    assertFalse(loud.state.markOff(OffCause.SERVICE_DEAD, t0, notify = true).notify)
  }

  @Test
  fun `fechar devolve a entrada uma vez e libera nova notificacao`() {
    val opened = HealthState().markOff(OffCause.SERVICE_DEAD, t0, notify = true).state
    val closed = opened.markOn(OffCause.SERVICE_DEAD)
    assertEquals(t0, closed.closed?.since)
    assertNull(closed.state.markOn(OffCause.SERVICE_DEAD).closed)
    assertTrue(closed.state.markOff(OffCause.SERVICE_DEAD, t0, notify = true).notify)
  }

  @Test
  fun `permissao nunca dada e so referencia, revogar e restaurar mudam`() {
    val (s1, c1) = HealthState().observePermission("usageAccess", false)
    assertEquals(PermissionChange.BASELINE, c1)
    val (s2, c2) = s1.observePermission("usageAccess", false)
    assertEquals(PermissionChange.NONE, c2)
    val (s3, c3) = s2.observePermission("usageAccess", true)
    assertEquals(PermissionChange.RESTORED, c3)
    val (_, c4) = s3.observePermission("usageAccess", false)
    assertEquals(PermissionChange.REVOKED, c4)
  }

  @Test
  fun `estado sobrevive a ida e volta em JSON e texto ruim vira vazio`() {
    val state = HealthState()
      .markOff(OffCause.PERMISSION_OVERLAY, t0, notify = true).state
      .observePermission("overlay", false).first
    assertEquals(state, HealthState.parse(state.toJson().toString()))
    assertEquals(HealthState(), HealthState.parse("{quebrado"))
    assertEquals(HealthState(), HealthState.parse(null))
  }

  @Test
  fun `batimento le e grava o mesmo instante`() {
    assertEquals(t0, ClockMark.parse(t0.toJson().toString()))
    assertNull(ClockMark.parse("{\"wall\":1}"))
    assertNull(ClockMark.parse(""))
  }
}
