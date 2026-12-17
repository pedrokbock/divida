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
      "entries": [
        { "at": 1765951140000,
          "blockedPackages": ["com.zhiliaoapp.musically", "com.kwai.video"],
          "blockedContent": ["instagram_reels", "youtube_shorts"],
          "overdue": [{ "id": "t1", "title": "Mandar o relatório", "dueAt": 1765951139999 }] },
        { "at": 1765929600000, "blockedPackages": [], "blockedContent": [], "overdue": [] }
      ]
    }
  """.trimIndent()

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
