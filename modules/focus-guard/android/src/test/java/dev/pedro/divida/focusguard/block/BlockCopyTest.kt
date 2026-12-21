package dev.pedro.divida.focusguard.block

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

// Testes JVM dos textos da tela de bloqueio.
class BlockCopyTest {
  private val now = 1_765_951_140_000L
  private val min = 60_000L

  @Test
  fun `Reels com tarefa atrasada cobra e deixa voltar pro feed`() {
    val copy = BlockCopy.build("instagram_reels", listOf(BlockCopy.BlockTask("t1", "Enviar orçamento", now - 192 * min)), now, null)
    assertEquals("Reels do Instagram", copy.kicker)
    assertEquals("Primeiro, a promessa.", copy.title)
    assertTrue(copy.body.startsWith("Você tem uma tarefa atrasada."))
    assertTrue(copy.body.contains("feed"))
    assertEquals(listOf(BlockCopy.TaskLine("t1", "Enviar orçamento", "Atrasada há 3h12")), copy.tasks)
    assertEquals("Voltar pro feed", copy.secondaryLabel)
    assertFalse(copy.secondaryLeavesApp)
  }

  @Test
  fun `app inteiro mostra o nome do app e sai pra tela inicial`() {
    val copy = BlockCopy.build("app", listOf(BlockCopy.BlockTask("a", "A", now - min), BlockCopy.BlockTask("b", "B", now - min)), now, "TikTok")
    assertEquals("TikTok", copy.kicker)
    assertTrue(copy.body.startsWith("Você tem 2 tarefas atrasadas."))
    assertEquals("Sair do app", copy.secondaryLabel)
    assertTrue(copy.secondaryLeavesApp)
  }

  @Test
  fun `sem tarefa atrasada explica que é regra do Controle de uso`() {
    val copy = BlockCopy.build("youtube_shorts", emptyList(), now, null)
    assertEquals("Bloqueado por você.", copy.title)
    assertTrue(copy.body.contains("Controle de uso"))
    assertTrue(copy.tasks.isEmpty())
    assertEquals("Abrir o Dívida", copy.primaryLabel)
    assertFalse(copy.secondaryLeavesApp)
  }

  @Test
  fun `app sem nome conhecido usa um título genérico`() {
    assertEquals("App bloqueado", BlockCopy.build("app", emptyList(), now, null).kicker)
    assertEquals("App bloqueado", BlockCopy.build("app", emptyList(), now, " ").kicker)
  }

  @Test
  fun `deep link de resolução leva o id e a ação`() {
    val copy = BlockCopy.build("app", listOf(BlockCopy.BlockTask("t1", "X", now - min)), now, "TikTok")
    val line = copy.tasks.single()
    assertEquals("divida://resolver/t1?acao=concluir", line.concludeLink)
    assertEquals("divida://resolver/t1?acao=arquivar", line.archiveLink)
    assertEquals("divida://resolver/a%20b%2Fc?acao=concluir", BlockCopy.resolveLink("a b/c", "concluir"))
    assertNull(BlockCopy.resolveLink("", "concluir"))
    assertNull(BlockCopy.resolveLink("  ", "arquivar"))
  }

  @Test
  fun `linha de uso de hoje é honesta`() {
    assertNull(BlockCopy.usageLine("TikTok", null, 0, true))
    assertEquals("Hoje você usou TikTok por menos de 1 min.", BlockCopy.usageLine("TikTok", 30_000L, 1, true))
    assertEquals("Hoje você já usou TikTok por 45 min, com 3 aberturas.", BlockCopy.usageLine("TikTok", 45 * min, 3, true))
    assertEquals(
      "Hoje você já usou Instagram por 1h20, com 1 abertura. O Android mede o app inteiro, não só os vídeos curtos.",
      BlockCopy.usageLine("Instagram", 80 * min, 1, false),
    )
    assertEquals("2h", BlockCopy.durationText(120 * min))
    assertEquals("Hoje você já usou este app por 5 min.", BlockCopy.usageLine(null, 5 * min, 0, true))
  }

  @Test
  fun `tempo de atraso por extenso`() {
    assertEquals("Venceu agora", BlockCopy.lateText(now - 30_000L, now))
    assertEquals("Atrasada há 25 min", BlockCopy.lateText(now - 25 * min, now))
    assertEquals("Atrasada há 2h", BlockCopy.lateText(now - 120 * min, now))
    assertEquals("Atrasada há 3h05", BlockCopy.lateText(now - 185 * min, now))
    assertEquals("Atrasada há 1 dia", BlockCopy.lateText(now - 25 * 60 * min, now))
    assertEquals("Atrasada há 3 dias", BlockCopy.lateText(now - 3 * 24 * 60 * min, now))
    assertEquals("Atrasada", BlockCopy.lateText(0L, now))
    // Relógio voltou: nunca mostra atraso negativo.
    assertEquals("Venceu agora", BlockCopy.lateText(now + 10 * min, now))
  }
}

// Limite de tempo por dia estourado (ADR 0017).
class BlockCopyLimitTest {
  private val limit = BlockCopy.LimitInfo(label = "Instagram", limitMs = 10 * 60_000L, usedMs = 10 * 60_000L + 5_000L)

  @Test
  fun `sem tarefa, o limite estourado explica o tempo e que volta amanha`() {
    val copy = BlockCopy.build("instagram_reels", emptyList(), 0L, "Instagram", limit)
    assertEquals("Limite de hoje atingido.", copy.title)
    assertTrue(copy.body.contains("10 min"))
    assertTrue(copy.body.contains("Volta amanhã."))
    assertTrue(copy.body.contains("feed"))
    assertTrue(copy.tasks.isEmpty())
    assertFalse(copy.secondaryLeavesApp)
    assertEquals(BlockCopy.Kind.LIMIT, copy.kind)
    assertEquals("10 min de 10 min", copy.limitSummary)
    assertEquals(1f, copy.limitFraction, 0.001f)
  }

  @Test
  fun `fracao do limite fica entre 0 e 1`() {
    assertEquals(0.5f, BlockCopy.limitFraction(5 * 60_000L, 10 * 60_000L), 0.001f)
    assertEquals(1f, BlockCopy.limitFraction(99 * 60_000L, 10 * 60_000L), 0.001f)
    assertEquals(0f, BlockCopy.limitFraction(-5L, 10 * 60_000L), 0.001f)
    assertEquals(1f, BlockCopy.limitFraction(0L, 0L), 0.001f)
  }

  @Test
  fun `app inteiro bloqueado por limite sai pra tela inicial`() {
    val copy = BlockCopy.build("app", emptyList(), 0L, "Jogo", limit.copy(label = ""))
    assertTrue(copy.body.contains("Jogo"))
    assertTrue(copy.secondaryLeavesApp)
  }

  @Test
  fun `com tarefa atrasada a cobranca vem antes do limite`() {
    val task = BlockCopy.BlockTask("t1", "Relatório", 0L)
    val copy = BlockCopy.build("app", listOf(task), 60_000L, "Jogo", limit)
    assertEquals("Primeiro, a promessa.", copy.title)
    assertEquals(BlockCopy.Kind.DEBT, copy.kind)
  }

  @Test
  fun `regra do Controle de uso e a versao RULE`() {
    assertEquals(BlockCopy.Kind.RULE, BlockCopy.build("app", emptyList(), 0L, "Jogo").kind)
  }

  @Test
  fun `contagem de dividas e linha de mais`() {
    assertEquals("1 em atraso", BlockCopy.debtCountText(1))
    assertEquals("5 em atraso", BlockCopy.debtCountText(5))
    assertNull(BlockCopy.moreText(3, 3))
    assertEquals("e mais 2…", BlockCopy.moreText(5, 3))
  }
}
