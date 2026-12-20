package dev.pedro.divida.focusguard.timeline

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

// Testes JVM do campo `timeLimits` do snapshot (ADR 0017).
class TimeLimitParserTest {
  private fun entries(json: String): List<TimelineEntry> =
    (TimelineParser.parse(json) as TimelineParser.Result.Ok).timeline.entries

  @Test
  fun `le limite de app com conteudo e limite de categoria`() {
    val limits = entries(
      """{"schemaVersion":1,"entries":[{"at":1,"timeLimits":[
        {"id":"app:com.instagram.android","label":"Instagram","dailyMs":600000,
         "apps":[{"packageName":"com.instagram.android","content":"instagram_reels"}]},
        {"id":"cat:game","label":"Jogos","dailyMs":3600000,
         "apps":[{"packageName":"a.jogo"},{"packageName":"b.jogo"}]}]}]}""",
    ).single().timeLimits
    assertEquals(2, limits.size)
    assertEquals(LimitApp("com.instagram.android", "instagram_reels"), limits[0].apps.single())
    assertEquals(listOf(null, null), limits[1].apps.map { it.content })
    assertEquals(3_600_000L, limits[1].dailyMs)
  }

  @Test
  fun `snapshot antigo sem timeLimits continua valido, sem limite`() {
    assertTrue(entries("""{"schemaVersion":1,"entries":[{"at":1}]}""").single().timeLimits.isEmpty())
  }

  @Test
  fun `limite malformado ou fora da faixa e ignorado sem invalidar o resto`() {
    val entry = entries(
      """{"schemaVersion":1,"entries":[{"at":1,"blockedPackages":["x"],"timeLimits":[
        {"id":"a","label":"A","dailyMs":10,"apps":[{"packageName":"a"}]},
        {"id":"b","label":"B","dailyMs":600000,"apps":[]},
        {"id":"c","label":"C","dailyMs":600000},
        "lixo",
        {"id":"d","label":"D","dailyMs":600000,"apps":[{"packageName":"d"}]}]}]}""",
    ).single()
    assertEquals(listOf("d"), entry.timeLimits.map { it.id })
    assertEquals(listOf("x"), entry.blockedPackages)
  }

  @Test
  fun `timeLimits que nao e lista nao invalida o snapshot`() {
    val result = TimelineParser.parse("""{"schemaVersion":1,"entries":[{"at":1,"timeLimits":"x"}]}""")
    assertTrue(result is TimelineParser.Result.Ok)
  }
}
