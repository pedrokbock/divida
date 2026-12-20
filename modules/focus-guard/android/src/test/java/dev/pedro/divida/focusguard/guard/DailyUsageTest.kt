package dev.pedro.divida.focusguard.guard

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

// Testes JVM do uso do dia de todos os apps (aba Uso).
class DailyUsageTest {
  private val h = 3_600_000L
  private val min = 60_000L
  private val day = 1_765_929_600_000L // início do "dia" nos testes
  private val labels = mapOf("a" to "App A", "b" to "App B", "c" to "App C")

  private fun resumed(pkg: String, at: Long) = UsageEventLite(pkg, UsageSummary.RESUMED, at)
  private fun paused(pkg: String, at: Long) = UsageEventLite(pkg, UsageSummary.PAUSED, at)

  @Test
  fun `soma todos os apps com ícone, ordena e ignora quem não está na lista`() {
    val events = listOf(
      resumed("a", day + h), paused("a", day + h + 10 * min),
      resumed("b", day + 2 * h), paused("b", day + 2 * h + 30 * min),
      resumed("sistema", day + 3 * h), paused("sistema", day + 4 * h),
    )
    val r = DailyUsage.compute(events, day, day + 24 * h, day + 24 * h, labels, withHours = false)
    assertEquals(listOf("b", "a"), r.apps.map { it.packageName })
    assertEquals(listOf("App B", "App A"), r.apps.map { it.label })
    assertEquals(40 * min, r.totalMs)
    assertEquals(1, r.apps[0].opens)
    assertNull(r.msByHour)
  }

  @Test
  fun `por hora numa consulta só e o futuro não conta`() {
    val now = day + 2 * h + 30 * min
    val events = listOf(
      resumed("a", day + 30 * min), paused("a", day + h + 15 * min), // cruza a virada da hora 0 pra 1
      resumed("b", day + 2 * h + 10 * min), // ainda aberto agora
    )
    val r = DailyUsage.compute(events, day, day + 24 * h, now, labels, withHours = true)
    val hours = r.msByHour!!
    assertEquals(24, hours.size)
    assertEquals(30 * min, hours[0])
    assertEquals(15 * min, hours[1])
    assertEquals(20 * min, hours[2]) // das 2h10 até "agora" (2h30)
    assertEquals(0L, hours[3])
    assertEquals(45 * min, r.apps.first { it.packageName == "a" }.foregroundMs)
    assertEquals(20 * min, r.apps.first { it.packageName == "b" }.foregroundMs)
    assertEquals(hours.sum(), r.totalMs)
  }

  @Test
  fun `app que já estava aberto na virada do dia conta a partir do começo`() {
    val events = listOf(paused("a", day + 20 * min))
    val r = DailyUsage.compute(events, day, day + 24 * h, day + 24 * h, labels, withHours = true)
    assertEquals(20 * min, r.apps.single().foregroundMs)
    assertEquals(20 * min, r.msByHour!![0])
  }

  @Test
  fun `sem eventos ou dia no futuro devolve vazio`() {
    val r = DailyUsage.compute(emptyList(), day, day + 24 * h, day + 24 * h, labels, withHours = true)
    assertEquals(0L, r.totalMs)
    assertEquals(emptyList<DailyAppUsage>(), r.apps)
    assertEquals(List(24) { 0L }, r.msByHour)
    val future = DailyUsage.compute(emptyList(), day, day + 24 * h, day - h, labels, withHours = false)
    assertEquals(0L, future.totalMs)
  }
}
