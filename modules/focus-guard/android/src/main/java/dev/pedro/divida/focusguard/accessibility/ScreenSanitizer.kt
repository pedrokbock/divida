package dev.pedro.divida.focusguard.accessibility

// Tira dados pessoais de uma tela antes de salvar uma captura. Kotlin puro.
//
// O que fica: id da view, classe, visível, selecionado, profundidade e palavras de
// interface conhecidas (vocabulário abaixo, em português e inglês).
// O que sai:
// - `text` (é onde ficam mensagens, legendas, comentários e nomes de usuário): só
//   fica se TODAS as palavras forem de interface ("Reels", "Comentários"). Senão
//   vira MASK, sem contar palavras nem tamanho.
// - `contentDescription` (rótulo de botão e aba): palavras fora do vocabulário
//   viram MASK uma a uma ("Foto do perfil de fulano" -> "Foto do perfil de ▢").
//   Acima de DESC_MAX caracteres vira MASK inteiro.
// - Qualquer palavra com @, #, link ou dígito vira MASK.
//
// Os detectores só leem id, visível, selecionado e os rótulos "Reels"/"Shorts",
// que estão no vocabulário: a decisão sobre a tela sanitizada é a mesma da tela
// crua (o ScreenFixturesTest confere isso em todas as fixtures).
object ScreenSanitizer {
  const val MASK = "▢"
  private const val DESC_MAX = 60
  private const val EDGE_PUNCT = ".,;:!?()[]{}\"'«»…·|/-"

  // Vocabulário de interface. Ampliar quando uma captura mascarar um rótulo de UI
  // útil. Nunca colocar nomes de pessoas ou contas.
  private val UI_WORDS: Set<String> = """
    reels reel shorts short stories story clips início home página inicial pesquisar pesquisa
    explorar explore search buscar busca perfil profile você you inscrições subscriptions
    inscrever-se inscrever subscribe inscrito subscribed curtir curtido curtidas curtida like
    liked likes não gostei dislike comentar comentários comentário comment comments compartilhar
    share enviar send salvar save salvo saved mais more opções options menu voltar back fechar
    close navigate up seguir seguindo follow following seguidores followers mensagens mensagem
    messages message direct novo nova new criar create câmera camera áudio audio música music
    original remix som sound silenciar mute unmute ativar desativar pausar pause reproduzir play
    tocar vídeo video vídeos videos foto photo fotos photos publicação publicações post posts
    notificações notifications atividade activity configurações settings ajuda help conta account
    contas accounts transmitir cast biblioteca library histórico history assistir watch depois
    later playlist playlists canal channel canais channels ao vivo live tendências trending
    para for de do da dos das por by e and o a os as um uma the of on in em no na with com
    your seu sua seus suas este esta this tela cheia full screen fullscreen exit sair legenda
    legendas captions sugerido sugeridos sugeridas suggested patrocinado sponsored anúncio ad ads
    ver see view todos all tudo aba tab selecionado selecionada selected botão button imagem
    image ícone icon miniatura thumbnail grade grid lista list carrossel carousel marcados tagged
    lugares places conversa conversas chat chats solicitações requests primário primary geral
    general responder reply sim yes ok cancelar cancel avançar next anterior previous próximo
    atualizar refresh carregando loading barra bar tempo time efeitos effects editar edit
    destaque destaques highlights sobre about informações info denunciar report ocultar hide
    bloquear block interessado interested not sem visualizações views instagram youtube
    adicione adicionar add um uma pessoas people other others outras outros
  """.trim().split(Regex("\\s+")).toSet()

  fun sanitize(nodes: List<ScreenNode>): List<ScreenNode> = nodes.map { sanitize(it) }

  fun sanitize(node: ScreenNode): ScreenNode = node.copy(
    text = node.text?.let { sanitizeText(it) },
    contentDescription = node.contentDescription?.let { sanitizeDesc(it) },
  )

  // Texto: tudo ou nada.
  fun sanitizeText(raw: String): String? {
    val tokens = tokens(raw) ?: return null
    return if (tokens.all { isUiWord(it) }) tokens.joinToString(" ") else MASK
  }

  // Content-description: palavra por palavra.
  fun sanitizeDesc(raw: String): String? {
    val tokens = tokens(raw) ?: return null
    val oneLine = tokens.joinToString(" ")
    if (oneLine.length > DESC_MAX) return MASK
    val masked = tokens.map { if (isUiWord(it)) it else MASK }
    // Junta máscaras seguidas ("▢ ▢ ▢" -> "▢"): não revela quantas palavras eram.
    val out = ArrayList<String>(masked.size)
    for (t in masked) if (!(t == MASK && out.lastOrNull() == MASK)) out += t
    return out.joinToString(" ")
  }

  private fun tokens(raw: String): List<String>? {
    val t = raw.trim().split(Regex("\\s+")).filter { it.isNotEmpty() }
    return t.ifEmpty { null }
  }

  private fun isUiWord(token: String): Boolean {
    if (token == MASK) return true
    if (token.any { it == '@' || it == '#' || it.isDigit() } || token.contains("http") || token.contains("www.")) return false
    val core = token.trim { it in EDGE_PUNCT }.lowercase()
    if (core.isEmpty()) return true // pontuação solta ("·", "...")
    return core in UI_WORDS
  }
}
