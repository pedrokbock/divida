package dev.pedro.divida.p1alarm

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class P1AlarmLogicTest {
  @Test fun linkConcluirAbreResolver() {
    assertEquals("divida://resolver/abc?acao=concluir", P1AlarmLogic.completeLink("abc"))
  }

  @Test fun linkAdiarAbreDetalhe() {
    assertEquals("divida://tarefa/abc", P1AlarmLogic.postponeLink("abc"))
  }

  @Test fun idComCaractereEspecialEhCodificado() {
    assertEquals("divida://tarefa/a%20b%2Fc", P1AlarmLogic.postponeLink("a b/c"))
  }

  @Test fun bootRestauraFuturoEAtrasoCurto() {
    val now = 1_000_000L
    assertTrue(P1AlarmLogic.shouldRestore(now + 5_000, now))
    assertTrue(P1AlarmLogic.shouldRestore(now - 60_000, now))
    assertFalse(P1AlarmLogic.shouldRestore(now - P1AlarmLogic.BOOT_GRACE_MS - 1, now))
  }

  @Test fun alarmeAtrasadoRestauradoToca1sDepois() {
    val now = 1_000_000L
    assertEquals(now + 1000, P1AlarmLogic.restoredFireAt(now - 10, now))
    assertEquals(now + 9000, P1AlarmLogic.restoredFireAt(now + 9000, now))
  }

  @Test fun registroGuardadoVoltaIgual() {
    val e = P1AlarmStore.parse(
      "id1", """{"taskId":"t1","title":"Pagar boleto","fireAt":123}""",
    )
    assertNotNull(e)
    assertEquals("t1", e!!.taskId)
    assertEquals(123L, e.fireAt)
  }

  @Test fun registroEstragadoEhIgnorado() {
    assertNull(P1AlarmStore.parse("id1", "{nao-json"))
  }

  @Test fun prazoEhOAlarmeMaisAAntecedencia() {
    assertEquals(1_000_000L + 5 * 60_000L, P1AlarmLogic.dueAt(1_000_000L))
  }

  @Test fun horaDoPrazoNoFusoDado() {
    // 2026-12-20 21:00:00 UTC = 18:00 em UTC-3.
    val utc21 = 1_797_800_400_000L
    assertEquals("21:00", P1AlarmLogic.timeText(utc21, java.util.TimeZone.getTimeZone("UTC")))
    assertEquals("18:00", P1AlarmLogic.timeText(utc21, java.util.TimeZone.getTimeZone("GMT-3")))
  }

  @Test fun situacaoDoPrazo() {
    val due = 10_000_000L
    val min = 60_000L
    assertEquals("Vence em 4 min", P1AlarmLogic.statusText(due, due - 4 * min))
    assertEquals("Vence agora", P1AlarmLogic.statusText(due, due - 30_000L))
    assertEquals("Vence agora", P1AlarmLogic.statusText(due, due + 30_000L))
    assertEquals("Venceu há 3 min", P1AlarmLogic.statusText(due, due + 3 * min))
    assertEquals("Venceu há 1h05", P1AlarmLogic.statusText(due, due + 65 * min))
    assertEquals("Vence em 2h", P1AlarmLogic.statusText(due, due - 120 * min))
  }
}
