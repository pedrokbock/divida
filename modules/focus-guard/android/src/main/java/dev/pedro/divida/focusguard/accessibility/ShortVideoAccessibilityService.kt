package dev.pedro.divida.focusguard.accessibility

import android.accessibilityservice.AccessibilityService
import android.content.Intent
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import dev.pedro.divida.focusguard.block.BlockScreen
import dev.pedro.divida.focusguard.guard.GuardEventLog
import dev.pedro.divida.focusguard.guard.TimeLimitGate
import dev.pedro.divida.focusguard.guard.TimeLimitPolicy
import dev.pedro.divida.focusguard.timeline.TimelineEntry
import dev.pedro.divida.focusguard.timeline.TimelineStore
import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale

// Serviço de Accessibility que barra Reels (Instagram) e Shorts (YouTube) sem
// bloquear o resto desses apps. Só do build pessoal: a Play não aceita esse uso.
//
// Fluxo: o Android avisa quando a tela do Instagram ou do YouTube muda (só esses
// dois pacotes, ver res/xml/accessibility_service_config.xml). O serviço espera um
// pouco pra juntar os avisos, lê a tela uma vez, roda o detector do app e, se for
// Reels/Shorts E a timeline mandar bloquear esse alvo agora, volta uma tela e abre
// a tela de bloqueio.
//
// Falha aberta: qualquer erro (timeline ilegível, árvore nula, exceção) resulta em
// NÃO bloquear, e o erro é registrado.
class ShortVideoAccessibilityService : AccessibilityService() {
  private val handler = Handler(Looper.getMainLooper())

  private val detectors: Map<String, ShortVideoDetector> =
    listOf(InstagramReelsDetector, YoutubeShortsDetector).associateBy { it.packageName }

  // Se já há uma leitura da tela agendada (junta vários avisos numa leitura só).
  private var evaluationPending = false
  private val evaluateRunnable = Runnable {
    evaluationPending = false
    evaluateSafely()
  }

  // Hora (relógio monotônico) do último bloqueio, pro debounce.
  private var lastBlockAt = Long.MIN_VALUE / 2

  // Modo diagnóstico: último resumo registrado por pacote e limite de frequência.
  private val lastSummaryByPackage = HashMap<String, String>()
  private val seenThrottle = Throttle(SEEN_INTERVAL_MS)
  private val errorThrottle = Throttle(ERROR_INTERVAL_MS)

  // Contadores agregados por hora (`accessibility_stats`), em vez de um evento por tela.
  private val stats = DetectionStats()

  // Captura armada: último resumo capturado por pacote e limite de frequência.
  private val lastCaptureByPackage = HashMap<String, String>()
  private val captureThrottle = Throttle(CAPTURE_INTERVAL_MS)

  override fun onServiceConnected() {
    super.onServiceConnected()
    GuardEventLog.record(this, "accessibility_connected")
  }

  override fun onAccessibilityEvent(event: AccessibilityEvent?) {
    val pkg = event?.packageName?.toString() ?: return
    if (pkg !in detectors) return

    when (event.eventType) {
      // Troca de tela/janela: reagenda pra logo, descartando o que estava na fila.
      AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED -> schedule(WINDOW_DELAY_MS, replace = true)
      // Mudança de conteúdo chega aos montes (vídeo tocando, rolagem). Só agenda se
      // não houver leitura na fila: no máximo uma leitura a cada CONTENT_DELAY_MS.
      AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED -> schedule(CONTENT_DELAY_MS, replace = false)
    }
  }

  override fun onInterrupt() {
    // Chamado quando o sistema quer interromper "feedback" (fala, vibração). Não damos feedback.
  }

  override fun onUnbind(intent: Intent?): Boolean {
    handler.removeCallbacks(evaluateRunnable)
    evaluationPending = false
    flushStats()
    GuardEventLog.record(this, "accessibility_disconnected")
    return super.onUnbind(intent)
  }

  override fun onDestroy() {
    flushStats() // vazio se o onUnbind já gravou
    super.onDestroy()
  }

  private fun flushStats() = recordStats(stats.flush())

  private fun recordStats(window: DetectionStats.Window?) {
    if (window == null) return
    try {
      GuardEventLog.record(this, "accessibility_stats", window.toJson().toString())
    } catch (t: Throwable) {
      // Contador é auxiliar: nunca derruba o serviço.
    }
  }

  private fun schedule(delayMs: Long, replace: Boolean) {
    if (evaluationPending) {
      if (!replace) return
      handler.removeCallbacks(evaluateRunnable)
    }
    evaluationPending = true
    handler.postDelayed(evaluateRunnable, delayMs)
  }

  private fun evaluateSafely() {
    try {
      evaluate()
    } catch (t: Throwable) {
      recordStats(stats.recordError(System.currentTimeMillis()))
      if (errorThrottle.tryAcquire("error", SystemClock.elapsedRealtime())) {
        val meta = JSONObject().put("message", "${t.javaClass.simpleName}: ${t.message}".take(300))
        GuardEventLog.record(this, "accessibility_error", meta.toString())
      }
    }
  }

  private fun evaluate() {
    // Raiz da janela ativa. Pode ser nula durante transições.
    val root = rootInActiveWindow ?: return
    val pkg = root.packageName?.toString()
    val detector = pkg?.let { detectors[it] }
    if (detector == null) {
      NodeExtractor.release(root)
      return
    }

    // Entrada atual da timeline (null = nada bloqueado). Se der erro, não bloqueia.
    val entry: TimelineEntry? = try {
      // Limite de tempo por dia (ADR 0017): soma os limites estourados do app da frente.
      TimelineStore.currentEntry(this)?.let {
        TimeLimitGate.effective(this, it, System.currentTimeMillis(), onlyPackage = detector.packageName)
      }
    } catch (t: Throwable) {
      null
    }
    val targetBlocked = entry?.blockedContent?.contains(detector.target) == true
    val diagnostic = AccessibilityPrefs.isDiagnosticEnabled(this)

    // Sem bloqueio ativo e sem diagnóstico, nem lê a árvore: economiza bateria.
    if (!targetBlocked && !diagnostic) {
      NodeExtractor.release(root)
      return
    }

    val nodes = NodeExtractor.extract(root) // extract() já devolve a raiz ao pool
    val detection = detector.detect(nodes)
    recordStats(stats.recordEvaluation(System.currentTimeMillis(), detector.target, detection))

    if (diagnostic) {
      recordSeen(detector, nodes, detection, targetBlocked)
      maybeCapture(detector, nodes, detection)
    }

    // targetBlocked só é true com entry não nula (o compilador sabe disso).
    if (detection.detected && targetBlocked) {
      block(detector, entry, detection)
    }
  }

  private fun block(detector: ShortVideoDetector, entry: TimelineEntry, detection: Detection) {
    // Debounce: depois de um bloqueio, ignora novas detecções por BLOCK_DEBOUNCE_MS.
    // Evita o laço "voltar, ainda vê Reels, voltar de novo" enquanto a tela troca.
    val now = SystemClock.elapsedRealtime()
    if (now - lastBlockAt < BLOCK_DEBOUNCE_MS) return
    lastBlockAt = now

    // Sai da tela de Reels/Shorts: toca na aba Início do app (o feed) e, se não
    // achar a aba, aperta "voltar". Assim, ao fechar a tela de bloqueio, a pessoa
    // cai no feed em vez de voltar pros Reels e entrar em ciclo.
    val exit = if (goToHomeTab(detector.packageName)) "home_tab" else {
      performGlobalAction(GLOBAL_ACTION_BACK)
      "back"
    }
    // ...e mostra a tela de bloqueio com as tarefas atrasadas.
    val hit = if (entry.overdue.isEmpty()) TimeLimitPolicy.hitFor(entry, detector.packageName, detector.target) else null
    BlockScreen.show(this, detector.target, entry.overdue, detector.packageName, hit)

    val meta = JSONObject()
      .put("target", detector.target)
      .put("package", detector.packageName)
      .put("signals", JSONArray(detection.signals))
      .put("exit", exit)
    if (hit != null) meta.put("limit", hit.id)
    GuardEventLog.record(this, "blocked_content", meta.toString())
    recordStats(stats.recordBlock(System.currentTimeMillis(), detector.target))
  }

  /**
   * Toca na aba Início do app (ver [HomeTab]). Procura primeiro pelo id e depois
   * pelo rótulo; clica no próprio nó ou no primeiro ancestral clicável.
   * Devolve false se não achou ou não conseguiu clicar. Nunca lança.
   */
  private fun goToHomeTab(packageName: String): Boolean {
    val targets = HomeTab.targetsFor(packageName) ?: return false
    val root = rootInActiveWindow ?: return false
    try {
      val candidates = ArrayList<AccessibilityNodeInfo>()
      for (id in targets.viewIds) candidates += root.findAccessibilityNodeInfosByViewId(id).orEmpty()
      for (label in targets.labels) candidates += root.findAccessibilityNodeInfosByText(label).orEmpty()
      for (node in candidates) {
        val screenNode = ScreenNode(
          viewId = node.viewIdResourceName,
          contentDescription = node.contentDescription?.toString(),
          text = node.text?.toString(),
          visible = node.isVisibleToUser,
        )
        if (HomeTab.matches(packageName, screenNode) && clickSelfOrAncestor(node)) return true
      }
      return false
    } catch (t: Throwable) {
      return false
    } finally {
      NodeExtractor.release(root)
    }
  }

  private fun clickSelfOrAncestor(start: AccessibilityNodeInfo): Boolean {
    var node: AccessibilityNodeInfo? = start
    var hops = 0
    while (node != null && hops < MAX_CLICK_HOPS) {
      if (node.isClickable) return node.performAction(AccessibilityNodeInfo.ACTION_CLICK)
      node = node.parent
      hops++
    }
    return false
  }

  // Captura armada pelo JS (armA11yCapture): salva a tela atual no formato das
  // fixtures, sanitizada. Só telas diferentes da última do pacote, no máximo uma a
  // cada CAPTURE_INTERVAL_MS. Erro aqui não pode afetar o bloqueio.
  private fun maybeCapture(detector: ShortVideoDetector, nodes: List<ScreenNode>, detection: Detection) {
    try {
      val now = System.currentTimeMillis()
      if (!AccessibilityPrefs.isCaptureArmed(this, now)) return
      val pkg = detector.packageName
      val summary = ScreenSummary.build(nodes)
      if (summary == lastCaptureByPackage[pkg]) return
      if (!captureThrottle.tryAcquire(pkg, SystemClock.elapsedRealtime())) return
      lastCaptureByPackage[pkg] = summary

      val json = A11yCaptures.build(now, detector, nodes, detection, appVersionOf(pkg), Locale.getDefault().toLanguageTag())
      val name = A11yCaptureStore.save(this, now, detector.target, json) ?: return
      val meta = JSONObject().put("file", name).put("package", pkg).put("detected", detection.detected)
      GuardEventLog.record(this, "accessibility_capture_saved", meta.toString())
    } catch (t: Throwable) {
      // Falha aberta: captura é só diagnóstico.
    }
  }

  // Versão do Instagram/YouTube, pra anotar na captura. Pode falhar por visibilidade
  // de pacotes (Android 11+); aí fica sem versão.
  private fun appVersionOf(pkg: String): String? = try {
    @Suppress("DEPRECATION")
    packageManager.getPackageInfo(pkg, 0).versionName
  } catch (t: Throwable) {
    null
  }

  private fun recordSeen(
    detector: ShortVideoDetector,
    nodes: List<ScreenNode>,
    detection: Detection,
    targetBlocked: Boolean
  ) {
    val pkg = detector.packageName
    val summary = ScreenSummary.build(nodes)
    // Só registra quando a tela mudou e, no máximo, uma vez a cada SEEN_INTERVAL_MS por pacote.
    if (summary == lastSummaryByPackage[pkg]) return
    if (!seenThrottle.tryAcquire(pkg, SystemClock.elapsedRealtime())) return
    lastSummaryByPackage[pkg] = summary

    val meta = JSONObject()
      .put("package", pkg)
      .put("detected", detection.detected)
      .put("signals", JSONArray(detection.signals))
      .put("targetBlocked", targetBlocked)
      .put("nodes", nodes.size)
      .put("summary", summary)
    GuardEventLog.record(this, "accessibility_seen", meta.toString())
  }

  private companion object {
    // Espera depois de trocar de tela, pra a árvore nova terminar de montar.
    const val WINDOW_DELAY_MS = 150L
    // Intervalo mínimo entre leituras disparadas por mudança de conteúdo.
    const val CONTENT_DELAY_MS = 500L
    // Janela em que um novo bloqueio é ignorado depois de um bloqueio.
    const val BLOCK_DEBOUNCE_MS = 2000L
    // Modo diagnóstico: no máximo um `accessibility_seen` a cada 3 s por pacote.
    const val SEEN_INTERVAL_MS = 3000L
    // No máximo um `accessibility_error` por minuto.
    const val ERROR_INTERVAL_MS = 60_000L
    // Captura armada: no máximo uma captura a cada 2 s por pacote.
    const val CAPTURE_INTERVAL_MS = 2000L
    // Quantos níveis subir procurando um pai clicável da aba Início.
    const val MAX_CLICK_HOPS = 4
  }
}
