package dev.pedro.divida.focusguard.accessibility

// Resumo compacto da tela para o modo diagnóstico (evento `accessibility_seen`).
// Kotlin puro, testável na JVM.
//
// Formato: itens separados por " | ", cada um "id" ou "id[rótulo]" ou "[rótulo]",
// com "*" no fim quando o nó está selecionado. Só nós visíveis, sem repetição,
// cortado em `maxChars`.
//
// Privacidade: o texto (`text`) dos nós NÃO entra, porque no direct ele é o conteúdo
// das mensagens. O content-description entra cortado em LABEL_MAX caracteres; ele é
// o que identifica abas e botões. O resumo fica só no aparelho.
object ScreenSummary {
  const val DEFAULT_MAX_CHARS = 1500
  private const val LABEL_MAX = 30

  fun build(nodes: List<ScreenNode>, maxChars: Int = DEFAULT_MAX_CHARS): String {
    val seen = LinkedHashSet<String>()
    for (node in nodes) {
      if (!node.visible) continue
      val id = node.shortId
      val desc = node.contentDescription?.trim()?.takeIf { it.isNotEmpty() }?.let {
        val oneLine = it.replace(Regex("\\s+"), " ")
        if (oneLine.length > LABEL_MAX) oneLine.take(LABEL_MAX) + "…" else oneLine
      }
      if (id == null && desc == null) continue
      val item = buildString {
        if (id != null) append(id)
        if (desc != null) append('[').append(desc).append(']')
        if (node.selected) append('*')
      }
      seen += item
    }

    val out = StringBuilder()
    for (item in seen) {
      val extra = if (out.isEmpty()) item.length else item.length + 3
      if (out.length + extra > maxChars) {
        out.append(" | …")
        break
      }
      if (out.isNotEmpty()) out.append(" | ")
      out.append(item)
    }
    return out.toString()
  }
}

// Limite de frequência simples por chave (ex.: por pacote). Kotlin puro.
class Throttle(private val intervalMs: Long) {
  private val last = HashMap<String, Long>()

  // Devolve true (e marca a hora) se já passou `intervalMs` desde a última vez.
  fun tryAcquire(key: String, now: Long): Boolean {
    val prev = last[key]
    if (prev != null && now - prev in 0 until intervalMs) return false
    last[key] = now
    return true
  }
}
