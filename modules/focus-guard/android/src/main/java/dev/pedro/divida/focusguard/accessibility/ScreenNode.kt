package dev.pedro.divida.focusguard.accessibility

// Representação simplificada de um nó da tela, em Kotlin puro (sem Android).
// O serviço converte cada AccessibilityNodeInfo nisto; os detectores só olham
// esta lista, por isso dá pra testar a lógica na JVM sem celular.
data class ScreenNode(
  // Id completo do Android, ex.: "com.instagram.android:id/clips_tab". Pode faltar.
  val viewId: String? = null,
  val className: String? = null,
  val contentDescription: String? = null,
  val text: String? = null,
  // Se o nó aparece na tela pro usuário (isVisibleToUser).
  val visible: Boolean = true,
  // Se o nó está selecionado (aba ativa da barra inferior, por exemplo).
  val selected: Boolean = false,
  // Profundidade na árvore (0 = raiz). Só informativo: os detectores não usam,
  // mas ajuda a ler uma captura (docs/manutencao-accessibility.md).
  val depth: Int = 0
) {
  // Só o nome depois de ":id/", ex.: "clips_tab". Em minúsculas pra comparar.
  val shortId: String? =
    viewId?.substringAfter(":id/", viewId)?.lowercase()?.takeIf { it.isNotBlank() }

  // Rótulo do nó: content-description ou, se faltar, o texto.
  val label: String? =
    (contentDescription?.takeIf { it.isNotBlank() } ?: text?.takeIf { it.isNotBlank() })?.trim()
}

// Resultado de um detector: se achou a tela e quais sinais pesaram (vão pro log).
//
// `ambiguous`: a tela tinha indício de vídeo curto, mas o detector não decidiu (ex.:
// aba Reels/Shorts selecionada sem nenhum id de player, ou os dois sinais médios
// vetados por um marcador). Nunca bloqueia; só entra nos contadores
// (`accessibility_stats`). Muitas ambíguas seguidas = o app provavelmente mudou.
data class Detection(
  val detected: Boolean,
  val signals: List<String>,
  val ambiguous: Boolean = false
) {
  companion object {
    val NONE = Detection(false, emptyList())
  }
}

// Um detector olha a lista de nós e diz se a tela é de vídeo curto.
interface ShortVideoDetector {
  // Pacote do app que o detector entende.
  val packageName: String

  // Alvo da timeline (`blockedContent`) que esse detector aplica.
  val target: String

  fun detect(nodes: List<ScreenNode>): Detection
}
