package dev.pedro.divida.focusguard.timeline

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

// Testes JVM (sem celular) do parse e da escolha de entrada da timeline.
class TimelineParserTest {
  private val sample = """
    {
      "schemaVersion": 1,
      "version": 42,
      "generatedAtWall": 1765929600000,
      "friction": { "delayMs": 8000, "graceMs": 600000 },
      "entries": [
        { "at": 1765951140000,
          "watchedPackages": ["com.zhiliaoapp.musically", "com.kwai.video"],
          "blockedPackages": ["com.zhiliaoapp.musically", "com.kwai.video"],
          "blockedContent": ["instagram_reels", "youtube_shorts"],
          "overdue": [{ "id": "t1", "title": "Mandar o relatório", "dueAt": 1765951139999 }] },
        { "at": 1765929600000, "watchedPackages": ["com.kwai.video"],
          "blockedPackages": [], "blockedContent": [], "overdue": [] }
      ]
    }
  """.trimIndent()

  @Test
  fun `le apps vigiados e parametros do atrito`() {
    val timeline = ok(sample)
    assertEquals(listOf("com.kwai.video"), timeline.entries[0].watchedPackages)
    assertEquals(FrictionConfig(delayMs = 8000L, graceMs = 600000L), timeline.friction)
  }

  @Test
  fun `snapshot sem os campos do atrito continua valido, sem vigiados e com padrao`() {
    val timeline = ok("""{"schemaVersion":1,"entries":[{"at":5,"blockedPackages":["a"]}]}""")
    assertTrue(timeline.entries.single().watchedPackages.isEmpty())
    assertEquals(FrictionConfig(), timeline.friction)
  }

  @Test
  fun `friction estranho nunca invalida o snapshot, cai no padrao campo a campo`() {
    val cases = mapOf(
      """{"delayMs":-1,"graceMs":600000}""" to FrictionConfig(graceMs = 600000L),
      """{"delayMs":999999999,"graceMs":"x"}""" to FrictionConfig(),
      """{"delayMs":0,"graceMs":0}""" to FrictionConfig(delayMs = 0L, graceMs = 0L),
      "[]" to FrictionConfig(),
      "\"texto\"" to FrictionConfig(),
    )
    for ((friction, expected) in cases) {
      val timeline = ok("""{"schemaVersion":1,"friction":$friction,"entries":[]}""")
      assertEquals("friction=$friction", expected, timeline.friction)
    }
  }

  private fun ok(text: String): Timeline {
    val result = TimelineParser.parse(text)
    assertTrue("esperava Ok, veio $result", result is TimelineParser.Result.Ok)
    return (result as TimelineParser.Result.Ok).timeline
  }

  @Test
  fun `le o formato do contrato e ordena por at`() {
    val timeline = ok(sample)
    assertEquals(42L, timeline.version)
    assertEquals(2, timeline.entries.size)
    assertEquals(1765929600000L, timeline.entries[0].at)
    val blocked = timeline.entries[1]
    assertEquals(listOf("com.zhiliaoapp.musically", "com.kwai.video"), blocked.blockedPackages)
    assertEquals(listOf("instagram_reels", "youtube_shorts"), blocked.blockedContent)
    assertEquals(OverdueTask("t1", "Mandar o relatório", 1765951139999L), blocked.overdue.single())
  }

  @Test
  fun `escolhe a ultima entrada com at menor ou igual a agora`() {
    val entries = ok(sample).entries
    assertNull(TimelineParser.pickEntry(entries, 1765929599999L))
    assertEquals(1765929600000L, TimelineParser.pickEntry(entries, 1765929600000L)!!.at)
    assertEquals(1765929600000L, TimelineParser.pickEntry(entries, 1765951139999L)!!.at)
    assertEquals(1765951140000L, TimelineParser.pickEntry(entries, 1765951140000L)!!.at)
    assertEquals(1765951140000L, TimelineParser.pickEntry(entries, Long.MAX_VALUE)!!.at)
  }

  @Test
  fun `lista vazia nao bloqueia nada`() {
    assertNull(TimelineParser.pickEntry(emptyList(), 1L))
  }

  @Test
  fun `campos de lista ausentes viram listas vazias`() {
    val timeline = ok("""{"schemaVersion":1,"entries":[{"at":5}]}""")
    val entry = timeline.entries.single()
    assertTrue(entry.blockedPackages.isEmpty())
    assertTrue(entry.overdue.isEmpty())
    assertEquals(false, entry.blocksSomething)
  }

  @Test
  fun `falha aberta em schema desconhecido, JSON quebrado ou entrada sem at`() {
    val invalid = listOf(
      """{"schemaVersion":2,"entries":[]}""",
      """{"entries":[]}""",
      """{"schemaVersion":1}""",
      """{"schemaVersion":1,"entries":[{"blockedPackages":[]}]}""",
      """{"schemaVersion":1,"entries":[{"at":1,"overdue":[{"id":"x"}]}]}""",
      """{"schemaVersion":1,"entries":[""",
      "",
    )
    for (text in invalid) {
      val result = TimelineParser.parse(text)
      assertTrue("esperava Invalid para: $text", result is TimelineParser.Result.Invalid)
    }
  }
}
