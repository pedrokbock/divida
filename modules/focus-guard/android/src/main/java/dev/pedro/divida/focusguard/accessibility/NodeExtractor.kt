package dev.pedro.divida.focusguard.accessibility

import android.os.Build
import android.view.accessibility.AccessibilityNodeInfo

// Converte a árvore de AccessibilityNodeInfo (objetos do Android) numa lista de
// ScreenNode (Kotlin puro), que é o que os detectores e o resumo leem.
//
// Limites pra não pesar: no máximo MAX_NODES nós e MAX_DEPTH níveis. Não desce em
// nós invisíveis (páginas fora da tela de um pager, por exemplo), só registra o nó.
object NodeExtractor {
  private const val MAX_NODES = 400
  private const val MAX_DEPTH = 40

  fun extract(root: AccessibilityNodeInfo): List<ScreenNode> {
    val out = ArrayList<ScreenNode>()
    // Fila de (nó, profundidade): percorre em largura, então a barra de abas e os
    // contêineres grandes, que ficam perto da raiz, entram antes do corte.
    val queue = ArrayDeque<Pair<AccessibilityNodeInfo, Int>>()
    queue.addLast(root to 0)

    while (queue.isNotEmpty()) {
      val (node, depth) = queue.removeFirst()
      if (out.size >= MAX_NODES) {
        release(node)
        continue
      }
      val visible = node.isVisibleToUser
      out += ScreenNode(
        viewId = node.viewIdResourceName, // só vem preenchido com flagReportViewIds
        className = node.className?.toString(),
        contentDescription = node.contentDescription?.toString(),
        text = node.text?.toString(),
        visible = visible,
        selected = node.isSelected,
        depth = depth
      )
      if ((visible || depth == 0) && depth < MAX_DEPTH) {
        for (i in 0 until node.childCount) {
          val child = node.getChild(i) ?: continue
          queue.addLast(child to depth + 1)
        }
      }
      release(node)
    }
    return out
  }

  // Antes do Android 13, cada AccessibilityNodeInfo obtido precisa ser devolvido
  // ao pool com recycle(). Do 13 em diante isso não faz nada e foi descontinuado.
  @Suppress("DEPRECATION")
  fun release(node: AccessibilityNodeInfo) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) node.recycle()
  }
}
