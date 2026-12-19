package dev.pedro.divida.focusguard.accessibility

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import org.junit.runner.RunWith
import org.junit.runners.Parameterized
import java.io.File

// Roda os detectores em todas as telas resumidas de src/test/resources/screens/.
// O resultado esperado fica no próprio arquivo (`expected`). Pra adicionar um caso,
// basta soltar um .json novo na pasta (docs/manutencao-accessibility.md).
@RunWith(Parameterized::class)
class ScreenFixturesTest(private val fileName: String, private val file: File) {
  companion object {
    private val detectors: Map<String, ShortVideoDetector> =
      listOf(InstagramReelsDetector, YoutubeShortsDetector).associateBy { it.packageName }

    fun fixtureFiles(): List<File> {
      val url = ScreenFixturesTest::class.java.classLoader!!.getResource("screens")
        ?: error("pasta de fixtures screens/ não encontrada no classpath de teste")
      return File(url.toURI()).listFiles { f -> f.name.endsWith(".json") }!!.sortedBy { it.name }
    }

    @JvmStatic
    @Parameterized.Parameters(name = "{0}")
    fun data(): List<Array<Any>> = fixtureFiles().map { arrayOf<Any>(it.nameWithoutExtension, it) }
  }

  private val fixture by lazy { ScreenFixtureCodec.parse(file.readText(Charsets.UTF_8), fileName) }

  @Test fun detectorDaOResultadoEsperado() {
    val expected = fixture.expected
    assertNotNull("$fileName: falta \"expected\" (captura ainda não revisada?)", expected)
    val detector = detectors[fixture.packageName] ?: return fail("$fileName: pacote sem detector: ${fixture.packageName}")
    val d = detector.detect(fixture.nodes)
    assertEquals("$fileName: detected (sinais: ${d.signals})", expected!!.detected, d.detected)
    for (s in expected.signals) assertTrue("$fileName: faltou o sinal $s em ${d.signals}", s in d.signals)
    expected.ambiguous?.let { assertEquals("$fileName: ambiguous (sinais: ${d.signals})", it, d.ambiguous) }
    if (d.detected) assertFalse("$fileName: detectada não pode ser ambígua", d.ambiguous)
  }

  @Test fun categoriaBateComOEsperado() {
    val category = fixture.category
    assertTrue("$fileName: categoria inválida: $category (aceitas: ${FixtureCategories.ALL})", category in FixtureCategories.ALL)
    // Feed, direct e companhia NUNCA bloqueiam: impede "consertar" o teste trocando o esperado.
    if (category in FixtureCategories.NEVER_DETECT) {
      assertFalse("$fileName: categoria $category nunca pode bloquear", fixture.expected!!.detected)
    }
  }

  @Test fun nomeDoArquivoBateComName() {
    assertEquals(fileName, fixture.name)
  }

  @Test fun sanitizarNaoMudaADecisao() {
    // Uma captura é sanitizada antes de salvar; a decisão tem que ser a mesma da tela crua.
    val detector = detectors.getValue(fixture.packageName)
    val raw = detector.detect(fixture.nodes)
    val clean = detector.detect(ScreenSanitizer.sanitize(fixture.nodes))
    assertEquals("$fileName: sanitizar mudou a decisão", raw, clean)
  }

  @Test fun codecIdaEVolta() {
    val again = ScreenFixtureCodec.parse(ScreenFixtureCodec.encode(fixture))
    assertEquals(fixture, again)
  }
}
