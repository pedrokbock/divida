package dev.pedro.divida.focusguard.accessibility

import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

// Regras puras das capturas do modo diagnóstico (testadas na JVM). O disco fica
// com A11yCaptureStore.
//
// Uma captura é a tela atual no formato das fixtures (ScreenFixture), já
// sanitizada (ScreenSanitizer), com `expected: null` e `observed` = o que o
// detector disse na hora.
object A11yCaptures {
  // No máximo MAX_FILES capturas e MAX_TOTAL_BYTES no total; as mais antigas saem.
  const val MAX_FILES = 30
  const val MAX_TOTAL_BYTES = 1024 * 1024L
  // Teto por arquivo. Passou: corta os nós invisíveis e, se ainda não couber, o fim.
  const val MAX_FILE_BYTES = 96 * 1024

  private const val PREFIX = "captura-"
  private val NAME_RE = Regex("^captura-(\\d{8}-\\d{6}-\\d{3})-([a-z_]+)\\.json$")

  // Nome ordenável pela hora (UTC): captura-20261217-101530-123-instagram_reels.json
  fun fileName(at: Long, target: String): String {
    val fmt = SimpleDateFormat("yyyyMMdd-HHmmss-SSS", Locale.ROOT).apply { timeZone = TimeZone.getTimeZone("UTC") }
    val safeTarget = target.lowercase().filter { it in 'a'..'z' || it == '_' }.ifEmpty { "desconhecido" }
    return "$PREFIX${fmt.format(Date(at))}-$safeTarget.json"
  }

  // Aceita só nomes gerados por fileName (impede "../" vindo do JS).
  fun isValidName(name: String): Boolean = NAME_RE.matches(name)

  fun targetOf(name: String): String? = NAME_RE.matchEntire(name)?.groupValues?.get(2)

  data class StoredFile(val name: String, val sizeBytes: Long)

  // Quais arquivos apagar pra caber nos limites, contando com um novo de `incomingBytes`.
  fun toDelete(
    existing: List<StoredFile>,
    incomingBytes: Long,
    maxFiles: Int = MAX_FILES,
    maxTotalBytes: Long = MAX_TOTAL_BYTES,
  ): List<String> {
    val sorted = existing.filter { isValidName(it.name) }.sortedBy { it.name } // mais antigo primeiro
    var count = sorted.size + 1
    var total = sorted.sumOf { it.sizeBytes } + incomingBytes
    val out = ArrayList<String>()
    for (f in sorted) {
      if (count <= maxFiles && total <= maxTotalBytes) break
      out += f.name
      count--
      total -= f.sizeBytes
    }
    return out
  }

  // Monta o JSON da captura. Sanitiza e respeita MAX_FILE_BYTES.
  fun build(
    at: Long,
    detector: ShortVideoDetector,
    nodes: List<ScreenNode>,
    detection: Detection,
    appVersion: String?,
    locale: String?,
    maxBytes: Int = MAX_FILE_BYTES,
  ): String {
    val clean = ScreenSanitizer.sanitize(nodes)
    fun encode(list: List<ScreenNode>, note: String?) = ScreenFixtureCodec.encode(
      ScreenFixture(
        name = fileName(at, detector.target).removeSuffix(".json"),
        packageName = detector.packageName,
        nodes = list,
        description = listOfNotNull("Captura do modo diagnóstico. Preencher category e expected.", note).joinToString(" "),
        appVersion = appVersion,
        locale = locale,
        category = null,
        source = "captura",
        capturedAt = at,
        expected = null,
        observed = ScreenFixture.Observed(detection.detected, detection.signals, detection.ambiguous),
      )
    )

    var json = encode(clean, null)
    if (json.toByteArray(Charsets.UTF_8).size <= maxBytes) return json
    val visibleOnly = clean.filter { it.visible }
    json = encode(visibleOnly, "Nós invisíveis cortados pelo limite de tamanho.")
    if (json.toByteArray(Charsets.UTF_8).size <= maxBytes) return json
    // Corta o fim (a extração é em largura: o que sai é o mais fundo da árvore).
    var keep = visibleOnly.size
    while (keep > 0) {
      keep = keep * 3 / 4
      json = encode(visibleOnly.take(keep), "Cortada em $keep nós pelo limite de tamanho.")
      if (json.toByteArray(Charsets.UTF_8).size <= maxBytes) return json
    }
    return json
  }
}
