package dev.pedro.divida.focusguard.accessibility

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test

// Lógica pura do modo diagnóstico: formato das telas resumidas, sanitização,
// capturas (nome, rotação, tamanho) e contadores agregados.
class DiagnosticToolsTest {
  private val m = ScreenSanitizer.MASK

  // ---------- Codec ----------

  @Test fun codec_leCamposEPadroes() {
    val f = ScreenFixtureCodec.parse(
      """{"schema":1,"package":"com.instagram.android","category":"feed",
         "expected":{"detected":false},
         "nodes":[{"id":"a:id/x","desc":"Curtir","selected":true},{"cls":"V","visible":false,"depth":3}]}""",
      fallbackName = "arquivo"
    )
    assertEquals("arquivo", f.name)
    assertEquals(false, f.expected!!.detected)
    assertNull(f.expected!!.ambiguous)
    assertEquals(ScreenNode(viewId = "a:id/x", contentDescription = "Curtir", selected = true), f.nodes[0])
    assertEquals(ScreenNode(className = "V", visible = false, depth = 3), f.nodes[1])
  }

  @Test fun codec_capturaSemExpectedEhNull() {
    val f = ScreenFixtureCodec.parse("""{"schema":1,"package":"p","expected":null,"nodes":[]}""")
    assertNull(f.expected)
  }

  @Test fun codec_recusaFormatoErrado() {
    val bad = listOf(
      "não é json",
      """{"schema":2,"package":"p","nodes":[]}""",
      """{"schema":1,"nodes":[]}""",
      """{"schema":1,"package":"p"}""",
      """{"schema":1,"package":"p","nodes":[],"expected":{}}"""
    )
    for (text in bad) {
      try {
        ScreenFixtureCodec.parse(text)
        fail("devia recusar: $text")
      } catch (e: ScreenFixtureCodec.FormatException) {
        // esperado
      }
    }
  }

  @Test fun codec_umNoPorLinhaEIdaEVolta() {
    val f = ScreenFixture(
      name = "x", packageName = "p", category = "reels",
      expected = ScreenFixture.Expected(true, listOf("aba:clips_tab"), false),
      observed = ScreenFixture.Observed(true, listOf("aba:clips_tab"), false),
      nodes = listOf(ScreenNode(viewId = "p:id/a\"b", text = "linha\nquebrada"), ScreenNode(visible = false, depth = 1))
    )
    val text = ScreenFixtureCodec.encode(f)
    assertTrue(text.contains("\n    {\"depth\": 0, \"id\": \"p:id/a\\\"b\", \"text\": \"linha\\nquebrada\"},\n"))
    assertEquals(f, ScreenFixtureCodec.parse(text))
  }

  // ---------- Sanitização ----------

  @Test fun sanitiza_textoSoFicaSeForTodoDeInterface() {
    assertEquals("Comentários", ScreenSanitizer.sanitizeText("Comentários"))
    assertEquals("Message...", ScreenSanitizer.sanitizeText("Message..."))
    assertEquals(m, ScreenSanitizer.sanitizeText("bora amanhã? · 2 h"))
    assertEquals(m, ScreenSanitizer.sanitizeText("usuario.exemplo"))
    assertEquals(m, ScreenSanitizer.sanitizeText("Reels do pedro"))
    assertNull(ScreenSanitizer.sanitizeText("   "))
  }

  @Test fun sanitiza_descricaoMascaraPalavraAPalavra() {
    assertEquals("Reels", ScreenSanitizer.sanitizeDesc("Reels"))
    assertEquals("Página inicial", ScreenSanitizer.sanitizeDesc("Página inicial"))
    assertEquals("Foto do perfil de $m", ScreenSanitizer.sanitizeDesc("Foto do perfil de usuario.exemplo"))
    assertEquals("Reel by $m", ScreenSanitizer.sanitizeDesc("Reel by cat.lover.99"))
    // Máscaras seguidas viram uma só (não revela quantas palavras).
    assertEquals("Inscrever-se em $m", ScreenSanitizer.sanitizeDesc("Inscrever-se em @Canal Exemplo Grande"))
    assertEquals("Curtir este vídeo com mais $m pessoas", ScreenSanitizer.sanitizeDesc("Curtir este vídeo com mais 12 mil pessoas"))
    assertEquals(m, ScreenSanitizer.sanitizeDesc("x".repeat(61)))
  }

  @Test fun sanitiza_preservaIdClasseEEstado() {
    val n = ScreenNode(viewId = "p:id/row_inbox_digest", className = "TextView", text = "segredo", visible = false, selected = true, depth = 4)
    assertEquals(n.copy(text = m), ScreenSanitizer.sanitize(n))
  }

  // ---------- Capturas ----------

  @Test fun captura_nomeOrdenavelEValidado() {
    val name = A11yCaptures.fileName(1765951140123L, "instagram_reels")
    assertEquals("captura-20251217-055900-123-instagram_reels.json", name)
    assertTrue(A11yCaptures.isValidName(name))
    assertEquals("instagram_reels", A11yCaptures.targetOf(name))
    assertFalse(A11yCaptures.isValidName("../events.jsonl"))
    assertFalse(A11yCaptures.isValidName("captura-20251217-055900-123-x.json/../../a"))
  }

  @Test fun captura_rotacaoPorQuantidadeETamanho() {
    fun f(i: Int, size: Long) = A11yCaptures.StoredFile(A11yCaptures.fileName(i * 1000L, "youtube_shorts"), size)
    val files = (1..5).map { f(it, 100) }
    // Cabe: não apaga nada.
    assertEquals(emptyList<String>(), A11yCaptures.toDelete(files, 100, maxFiles = 6, maxTotalBytes = 1000))
    // Limite de 5 arquivos: o novo empurra o mais antigo.
    assertEquals(listOf(files[0].name), A11yCaptures.toDelete(files, 100, maxFiles = 5, maxTotalBytes = 1000))
    // Limite de bytes: 500 + 350 > 700 -> apaga os dois mais antigos.
    assertEquals(listOf(files[0].name, files[1].name), A11yCaptures.toDelete(files, 350, maxFiles = 10, maxTotalBytes = 700))
    // Arquivo estranho na pasta não entra na conta nem é apagado.
    assertEquals(emptyList<String>(), A11yCaptures.toDelete(listOf(A11yCaptures.StoredFile("outro.txt", 10_000)), 1, 1, 10))
  }

  @Test fun captura_viraFixtureSanitizadaComObserved() {
    val nodes = listOf(
      ScreenNode(viewId = "com.instagram.android:id/clips_tab", contentDescription = "Reels", selected = true),
      ScreenNode(viewId = "com.instagram.android:id/clips_author_username", text = "fulano.da.silva")
    )
    val d = InstagramReelsDetector.detect(nodes)
    val json = A11yCaptures.build(1000L, InstagramReelsDetector, nodes, d, "309.0", "pt-BR")
    assertFalse(json.contains("fulano"))
    val f = ScreenFixtureCodec.parse(json)
    assertEquals("captura", f.source)
    assertNull(f.expected)
    assertNull(f.category)
    assertEquals(d.signals, f.observed!!.signals)
    assertEquals("309.0", f.appVersion)
    assertEquals(d, InstagramReelsDetector.detect(f.nodes))
  }

  @Test fun captura_respeitaTetoDeTamanho() {
    val nodes = (1..400).map { ScreenNode(viewId = "p:id/botao_numero_$it", className = "android.widget.FrameLayout", visible = it % 2 == 0) }
    val d = Detection.NONE
    val json = A11yCaptures.build(0L, YoutubeShortsDetector, nodes, d, null, null, maxBytes = 8 * 1024)
    assertTrue(json.toByteArray().size <= 8 * 1024)
    val f = ScreenFixtureCodec.parse(json)
    assertTrue(f.nodes.all { it.visible })
    assertTrue(f.description!!.contains("Cortada"))
  }

  // ---------- Contadores ----------

  private val hit = Detection(true, listOf("aba:clips_tab"))
  private val miss = Detection.NONE
  private val ambiguous = Detection(false, listOf("rotulo:shorts"), ambiguous = true)

  @Test fun stats_somaNaJanelaEFechaNaVirada() {
    val s = DetectionStats(windowMs = 1000)
    assertNull(s.recordEvaluation(100, "instagram_reels", hit))
    assertNull(s.recordEvaluation(200, "instagram_reels", miss))
    assertNull(s.recordBlock(300, "instagram_reels"))
    assertNull(s.recordEvaluation(400, "youtube_shorts", ambiguous))
    assertNull(s.recordError(500))
    val w = s.recordEvaluation(1500, "youtube_shorts", miss)!!
    assertEquals(0L, w.start)
    assertEquals(1000L, w.end)
    assertEquals(1, w.errors)
    assertEquals(DetectionStats.Counts(evaluated = 2, detected = 1, blocked = 1), w.targets["instagram_reels"])
    assertEquals(DetectionStats.Counts(evaluated = 1, ambiguous = 1, ambiguousSample = listOf("rotulo:shorts")), w.targets["youtube_shorts"])
    // A avaliação das 1500 ficou na janela nova.
    assertEquals(DetectionStats.Counts(evaluated = 1), s.flush()!!.targets["youtube_shorts"])
    assertNull(s.flush())
  }

  @Test fun stats_relogioVoltandoFechaAJanela() {
    val s = DetectionStats(windowMs = 1000)
    s.recordEvaluation(5500, "instagram_reels", miss)
    val w = s.recordEvaluation(2100, "instagram_reels", miss)!!
    assertEquals(5000L, w.start)
  }

  @Test fun stats_janelaSemNadaNaoGeraEvento() {
    assertNull(DetectionStats().flush())
  }

  @Test fun stats_json() {
    val s = DetectionStats(windowMs = 1000)
    s.recordEvaluation(10, "youtube_shorts", ambiguous)
    val json = JSONObject(s.flush()!!.toJson().toString())
    assertEquals(0L, json.getLong("from"))
    assertEquals(1000L, json.getLong("to"))
    val yt = json.getJSONObject("targets").getJSONObject("youtube_shorts")
    assertEquals(1, yt.getInt("evaluated"))
    assertEquals(1, yt.getInt("ambiguous"))
    assertEquals("rotulo:shorts", yt.getJSONArray("ambiguousSample").getString(0))
  }
}
