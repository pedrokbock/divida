package dev.pedro.divida.focusguard.accessibility

import org.json.JSONArray
import org.json.JSONObject

// "Tela resumida": o formato das fixtures de teste (src/test/resources/screens/)
// e das capturas do modo diagnóstico (filesDir/guard/a11y-capturas/). Mesmo
// formato nos dois lados, de propósito: uma captura vira fixture só preenchendo
// `expected` (passo a passo em docs/manutencao-accessibility.md).
//
// Kotlin puro + org.json (o do Android no aparelho, o de referência nos testes JVM).
//
// Exemplo:
// {
//   "schema": 1,
//   "name": "instagram-reels-aba-ptbr",
//   "description": "Aba Reels aberta pela barra inferior",
//   "package": "com.instagram.android",
//   "appVersion": "309.0.0.40.113",
//   "locale": "pt-BR",
//   "category": "reels",
//   "source": "manual",
//   "capturedAt": 1765951140000,
//   "expected": { "detected": true, "signals": ["aba:clips_tab"] },
//   "observed": { "detected": true, "signals": ["aba:clips_tab"], "ambiguous": false },
//   "nodes": [
//     {"depth": 0, "id": "com.instagram.android:id/clips_tab", "cls": "android.widget.FrameLayout",
//      "desc": "Reels", "selected": true}
//   ]
// }
//
// Nós: `id` (viewId completo ou só o nome curto), `cls`, `desc`, `text`, `depth`;
// `visible` só aparece quando é false e `selected` só quando é true.
data class ScreenFixture(
  val name: String,
  val packageName: String,
  val nodes: List<ScreenNode>,
  val description: String? = null,
  val appVersion: String? = null,
  val locale: String? = null,
  // Tipo de tela (ver FixtureCategories). Obrigatório nas fixtures; nas capturas fica null.
  val category: String? = null,
  // "manual" (escrita à mão), "captura" (salva pelo modo diagnóstico).
  val source: String? = null,
  val capturedAt: Long? = null,
  // O que o detector DEVE dizer. Null numa captura recém-salva: quem transforma em
  // fixture preenche.
  val expected: Expected? = null,
  // O que o detector disse na hora da captura (só informativo).
  val observed: Observed? = null,
) {
  data class Expected(
    val detected: Boolean,
    // Sinais que precisam aparecer (subconjunto); vazio = não confere.
    val signals: List<String> = emptyList(),
    // Se preenchido, confere também se a tela é ambígua.
    val ambiguous: Boolean? = null,
  )

  data class Observed(val detected: Boolean, val signals: List<String>, val ambiguous: Boolean)

  companion object {
    const val SCHEMA = 1
  }
}

// Tipos de tela aceitos em `category` e o que cada um deve dar.
object FixtureCategories {
  // Telas de vídeo curto: o detector TEM que achar.
  val MUST_DETECT = setOf("reels", "shorts")

  // Telas que NUNCA podem bloquear.
  val NEVER_DETECT = setOf(
    "feed", "direct", "stories", "perfil", "explorar", // Instagram
    "home", "inscricoes", "video", "busca", // YouTube
  )

  val ALL = MUST_DETECT + NEVER_DETECT
}

object ScreenFixtureCodec {
  class FormatException(message: String) : Exception(message)

  // Lê uma tela resumida. `fallbackName` (ex.: nome do arquivo) vale se faltar "name".
  fun parse(text: String, fallbackName: String = "sem-nome"): ScreenFixture {
    val json = try {
      JSONObject(text)
    } catch (e: Exception) {
      throw FormatException("JSON inválido: ${e.message}")
    }
    val schema = json.optInt("schema", -1)
    if (schema != ScreenFixture.SCHEMA) throw FormatException("schema $schema não suportado (esperado ${ScreenFixture.SCHEMA})")
    val pkg = json.optString("package", "").ifBlank { throw FormatException("falta \"package\"") }
    val nodesJson = json.optJSONArray("nodes") ?: throw FormatException("falta \"nodes\"")

    val nodes = (0 until nodesJson.length()).map { i ->
      val n = nodesJson.optJSONObject(i) ?: throw FormatException("nó $i não é objeto")
      ScreenNode(
        viewId = n.stringOrNull("id"),
        className = n.stringOrNull("cls"),
        contentDescription = n.stringOrNull("desc"),
        text = n.stringOrNull("text"),
        visible = n.optBoolean("visible", true),
        selected = n.optBoolean("selected", false),
        depth = n.optInt("depth", 0),
      )
    }

    return ScreenFixture(
      name = json.stringOrNull("name") ?: fallbackName,
      packageName = pkg,
      nodes = nodes,
      description = json.stringOrNull("description"),
      appVersion = json.stringOrNull("appVersion"),
      locale = json.stringOrNull("locale"),
      category = json.stringOrNull("category"),
      source = json.stringOrNull("source"),
      capturedAt = if (json.has("capturedAt") && !json.isNull("capturedAt")) json.getLong("capturedAt") else null,
      expected = json.optJSONObject("expected")?.let { e ->
        if (!e.has("detected")) throw FormatException("\"expected\" sem \"detected\"")
        ScreenFixture.Expected(
          detected = e.getBoolean("detected"),
          signals = e.optJSONArray("signals").strings(),
          ambiguous = if (e.has("ambiguous") && !e.isNull("ambiguous")) e.getBoolean("ambiguous") else null,
        )
      },
      observed = json.optJSONObject("observed")?.let { o ->
        ScreenFixture.Observed(
          detected = o.optBoolean("detected", false),
          signals = o.optJSONArray("signals").strings(),
          ambiguous = o.optBoolean("ambiguous", false),
        )
      },
    )
  }

  // Escreve no formato das fixtures: cabeçalho indentado e um nó por linha, pra
  // ficar legível e dar diff limpo no Git. Ordem das chaves fixa.
  fun encode(f: ScreenFixture): String {
    val sb = StringBuilder()
    sb.append("{\n")
    sb.append("  \"schema\": ").append(ScreenFixture.SCHEMA).append(",\n")
    sb.append("  \"name\": ").append(q(f.name)).append(",\n")
    f.description?.let { sb.append("  \"description\": ").append(q(it)).append(",\n") }
    sb.append("  \"package\": ").append(q(f.packageName)).append(",\n")
    f.appVersion?.let { sb.append("  \"appVersion\": ").append(q(it)).append(",\n") }
    f.locale?.let { sb.append("  \"locale\": ").append(q(it)).append(",\n") }
    sb.append("  \"category\": ").append(f.category?.let { q(it) } ?: "null").append(",\n")
    f.source?.let { sb.append("  \"source\": ").append(q(it)).append(",\n") }
    f.capturedAt?.let { sb.append("  \"capturedAt\": ").append(it).append(",\n") }
    sb.append("  \"expected\": ")
    val e = f.expected
    if (e == null) {
      sb.append("null")
    } else {
      sb.append("{ \"detected\": ").append(e.detected)
      if (e.signals.isNotEmpty()) sb.append(", \"signals\": ").append(strArray(e.signals))
      e.ambiguous?.let { sb.append(", \"ambiguous\": ").append(it) }
      sb.append(" }")
    }
    sb.append(",\n")
    f.observed?.let { o ->
      sb.append("  \"observed\": { \"detected\": ").append(o.detected)
        .append(", \"signals\": ").append(strArray(o.signals))
        .append(", \"ambiguous\": ").append(o.ambiguous).append(" },\n")
    }
    sb.append("  \"nodes\": [")
    f.nodes.forEachIndexed { i, n ->
      sb.append(if (i == 0) "\n" else ",\n")
      sb.append("    ").append(encodeNode(n))
    }
    sb.append(if (f.nodes.isEmpty()) "]\n" else "\n  ]\n")
    sb.append("}\n")
    return sb.toString()
  }

  fun encodeNode(n: ScreenNode): String {
    val parts = ArrayList<String>(7)
    parts += "\"depth\": ${n.depth}"
    n.viewId?.let { parts += "\"id\": ${q(it)}" }
    n.className?.let { parts += "\"cls\": ${q(it)}" }
    n.contentDescription?.let { parts += "\"desc\": ${q(it)}" }
    n.text?.let { parts += "\"text\": ${q(it)}" }
    if (!n.visible) parts += "\"visible\": false"
    if (n.selected) parts += "\"selected\": true"
    return parts.joinToString(prefix = "{", postfix = "}", separator = ", ")
  }

  // Aspas e escapes de JSON feitos à mão: o JSONObject.quote do Android escapa "/"
  // ("id\/clips_tab"), o de referência não. Assim captura e fixture saem iguais.
  private fun q(s: String): String {
    val sb = StringBuilder(s.length + 2).append('"')
    for (c in s) {
      when (c) {
        '"' -> sb.append("\\\"")
        '\\' -> sb.append("\\\\")
        '\n' -> sb.append("\\n")
        '\r' -> sb.append("\\r")
        '\t' -> sb.append("\\t")
        '\b' -> sb.append("\\b")
        '\u000C' -> sb.append("\\f")
        else -> if (c < ' ' || c == ' ' || c == ' ') sb.append(String.format(java.util.Locale.ROOT, "\\u%04x", c.code)) else sb.append(c)
      }
    }
    return sb.append('"').toString()
  }

  private fun strArray(items: List<String>): String = items.joinToString(prefix = "[", postfix = "]", separator = ", ") { q(it) }

  private fun JSONObject.stringOrNull(key: String): String? =
    if (has(key) && !isNull(key)) getString(key) else null

  private fun JSONArray?.strings(): List<String> =
    if (this == null) emptyList() else (0 until length()).map { getString(it) }
}
