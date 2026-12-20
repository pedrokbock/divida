package dev.pedro.divida.focusguard

import android.content.Context
import android.os.Build
import dev.pedro.divida.focusguard.accessibility.A11yCaptureStore
import dev.pedro.divida.focusguard.accessibility.AccessibilityPrefs
import dev.pedro.divida.focusguard.guard.DailyUsage
import dev.pedro.divida.focusguard.guard.ForegroundAppDetector
import dev.pedro.divida.focusguard.guard.GuardEventLog
import dev.pedro.divida.focusguard.guard.GuardFiles
import dev.pedro.divida.focusguard.guard.GuardPrefs
import dev.pedro.divida.focusguard.guard.InstalledApps
import dev.pedro.divida.focusguard.guard.Permissions
import dev.pedro.divida.focusguard.health.GuardHealth
import dev.pedro.divida.focusguard.health.HeartbeatStore
import dev.pedro.divida.focusguard.health.ScreenUsage
import dev.pedro.divida.focusguard.guard.UsageSummary
import dev.pedro.divida.focusguard.service.FocusGuardService
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// Ponte entre o JS e o lado nativo do bloqueio. As funções e os formatos de
// retorno seguem exatamente src/FocusGuardModule.ts e src/FocusGuard.types.ts.
// O trabalho de verdade fica nas outras classes; aqui só se delega.
class FocusGuardModule : Module() {
  private val context: Context
    get() = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    // Nome que o JS usa em requireNativeModule('FocusGuard').
    Name("FocusGuard")

    // Build.* são constantes do sistema; não pedem permissão nenhuma.
    Function("getDeviceInfo") {
      mapOf(
        "manufacturer" to Build.MANUFACTURER, // ex.: "samsung"
        "model" to Build.MODEL,               // ex.: "SM-M356B"
        "sdk" to Build.VERSION.SDK_INT,       // nível da API do Android (36 = Android 16)
        "release" to Build.VERSION.RELEASE    // versão "humana", ex.: "16"
      )
    }

    Function("getPermissionStatus") {
      Permissions.status(context)
    }

    // Prefere a Activity atual (abre por cima do app); sem ela usa o contexto do app.
    Function("openPermissionSettings") { kind: String ->
      Permissions.openSettings(appContext.currentActivity ?: context, kind)
    }

    // Chamado com o app aberto, então o Android permite iniciar o serviço.
    Function("startService") {
      FocusGuardService.start(context, "js")
      Unit
    }

    Function("stopService") {
      FocusGuardService.stop(context)
    }

    Function("isServiceRunning") {
      FocusGuardService.isRunning
    }

    Function("getForegroundApp") {
      if (Permissions.hasUsageAccess(context)) ForegroundAppDetector.queryOnce(context) else null
    }

    // Apps da gaveta, pra tela Controle de uso. Assíncrono: carregar os ícones demora.
    AsyncFunction("listInstalledApps") {
      InstalledApps.list(context).map { app ->
        mapOf(
          "package" to app.packageName,
          "label" to app.label,
          "icon" to app.iconBase64,
          "category" to app.category,
        )
      }
    }

    // Pacote e categoria do Android de cada app da gaveta, sem ícones (bloqueio por categoria).
    Function("listInstalledCategories") {
      InstalledApps.listCategories(context).map { (pkg, category) ->
        mapOf("package" to pkg, "category" to category)
      }
    }

    // Tempo de tela por app no intervalo (relatório). Sem permissão: lista vazia.
    Function("getUsageSummary") { fromMs: Double, toMs: Double, packages: List<String> ->
      UsageSummary.query(context, fromMs.toLong(), toMs.toLong(), packages).map { usage ->
        mapOf(
          "package" to usage.packageName,
          "foregroundMs" to usage.foregroundMs.toDouble(),
          "opens" to usage.opens,
        )
      }
    }

    // Uso do dia de todos os apps com ícone (aba Uso), numa consulta só. Sem permissão: null.
    Function("getDailyUsage") { dayStart: Double, dayEnd: Double, withHours: Boolean ->
      DailyUsage.query(context, dayStart.toLong(), dayEnd.toLong(), withHours)?.let { r ->
        mapOf(
          "totalMs" to r.totalMs.toDouble(),
          "apps" to r.apps.map { a ->
            mapOf(
              "package" to a.packageName,
              "label" to a.label,
              "foregroundMs" to a.foregroundMs.toDouble(),
              "opens" to a.opens,
            )
          },
          "msByHour" to r.msByHour?.map { it.toDouble() },
        )
      }
    }

    // Cria a pasta guard/ se faltar; o JS grava timeline.json.tmp e renomeia.
    Function("getTimelinePath") {
      GuardFiles.timeline(context).absolutePath
    }

    Function("notifyTimelineChanged") {
      FocusGuardService.timelineChanged()
    }

    // Saúde do bloqueio: batimento, se o usuário quer o serviço ligado e causas abertas.
    Function("getHealth") {
      val heartbeat = HeartbeatStore.read(context)?.let {
        mapOf("wall" to it.wall.toDouble(), "elapsed" to it.elapsed.toDouble(), "boot" to it.boot)
      }
      mapOf(
        "heartbeat" to heartbeat,
        "serviceEnabled" to GuardPrefs.isServiceEnabled(context),
        "open" to GuardHealth.openCauses(context).map { (cause, entry) ->
          mapOf("cause" to cause, "since" to entry.since.wall.toDouble())
        },
      )
    }

    // Tempo de tela ligada entre from e to (epoch ms), ou null se não der pra saber.
    Function("getScreenOnMs") { from: Double, to: Double ->
      ScreenUsage.interactiveMs(context, from.toLong(), to.toLong())?.toDouble()
    }

    Function("drainGuardEvents") {
      GuardEventLog.drain(context).map { event ->
        val map = mutableMapOf<String, Any>("type" to event.type, "at" to event.at.toDouble())
        if (event.meta != null) map["meta"] = event.meta
        map
      }
    }

    // ---- Modo diagnóstico do Accessibility (docs/manutencao-accessibility.md) ----

    Function("getA11yDiagnostic") {
      mapOf(
        "enabled" to AccessibilityPrefs.isDiagnosticEnabled(context),
        "captureUntil" to AccessibilityPrefs.captureUntil(context).toDouble()
      )
    }

    Function("setA11yDiagnostic") { enabled: Boolean ->
      AccessibilityPrefs.setDiagnosticEnabled(context, enabled)
    }

    // Arma a captura por `seconds` (máx. 10 min). Null se o diagnóstico está desligado.
    Function("armA11yCapture") { seconds: Double ->
      AccessibilityPrefs.armCapture(context, System.currentTimeMillis(), (seconds * 1000).toLong())?.toDouble()
    }

    Function("disarmA11yCapture") {
      AccessibilityPrefs.disarmCapture(context)
    }

    Function("listA11yCaptures") {
      A11yCaptureStore.list(context).map {
        mapOf(
          "name" to it.name,
          "at" to it.at.toDouble(),
          "target" to it.target,
          "sizeBytes" to it.sizeBytes.toDouble()
        )
      }
    }

    Function("readA11yCapture") { name: String ->
      A11yCaptureStore.read(context, name)
    }

    Function("clearA11yCaptures") {
      A11yCaptureStore.clear(context)
    }
  }
}
