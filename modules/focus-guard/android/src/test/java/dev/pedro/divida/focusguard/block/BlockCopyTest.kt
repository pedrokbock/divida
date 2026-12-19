package dev.pedro.divida.focusguard.block

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

// Testes JVM dos textos da tela de bloqueio.
class BlockCopyTest {
  private val now = 1_765_951_140_000L
  private val min = 60_000L

  @Test
  fun `Reels com tarefa atrasada cobra e deixa voltar pro feed`() {
    val copy = BlockCopy.build("instagram_reels", listOf("Enviar orçamento" to now - 192 * min), now, null)
    assertEquals("Reels do Instagram", copy.kicker)
    assertEquals("Primeiro, a promessa.", copy.title)
    assertTrue(copy.body.startsWith("Você tem uma tarefa atrasada."))
    assertTrue(copy.body.contains("feed"))
    assertEquals(listOf(BlockCopy.TaskLine("Enviar orçamento", "Atrasada há 3h12")), copy.tasks)
    assertEquals("Voltar pro feed", copy.secondaryLabel)
    assertFalse(copy.secondaryLeavesApp)
  }

  @Test
  fun `app inteiro mostra o nome do app e sai pra tela inicial`() {
    val copy = BlockCopy.build("app", listOf("A" to now - min, "B" to now - min), now, "TikTok")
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
