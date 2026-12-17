package dev.pedro.divida.focusguard

import android.content.Context
import android.os.Build
import dev.pedro.divida.focusguard.guard.ForegroundAppDetector
import dev.pedro.divida.focusguard.guard.GuardEventLog
import dev.pedro.divida.focusguard.guard.GuardFiles
import dev.pedro.divida.focusguard.guard.Permissions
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

    // Cria a pasta guard/ se faltar; o JS grava timeline.json.tmp e renomeia.
    Function("getTimelinePath") {
      GuardFiles.timeline(context).absolutePath
    }

    Function("notifyTimelineChanged") {
      FocusGuardService.timelineChanged()
    }

    Function("drainGuardEvents") {
      GuardEventLog.drain(context).map { event ->
        val map = mutableMapOf<String, Any>("type" to event.type, "at" to event.at.toDouble())
        if (event.meta != null) map["meta"] = event.meta
        map
      }
    }
  }
}
