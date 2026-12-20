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
}
