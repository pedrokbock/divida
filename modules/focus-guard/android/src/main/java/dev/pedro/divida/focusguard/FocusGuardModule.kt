package dev.pedro.divida.focusguard

import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// Módulo nativo do bloqueio. Por enquanto só expõe informações do aparelho,
// pra provar que o JS consegue chamar o Kotlin (critério da fase 1).
class FocusGuardModule : Module() {
  override fun definition() = ModuleDefinition {
    // Nome que o JS usa em requireNativeModule('FocusGuard').
    Name("FocusGuard")

    // Função síncrona: devolve um objeto que vira um objeto JS comum.
    // Build.* são constantes do sistema; não pedem permissão nenhuma.
    Function("getDeviceInfo") {
      mapOf(
        "manufacturer" to Build.MANUFACTURER, // ex.: "samsung"
        "model" to Build.MODEL,               // ex.: "SM-M356B"
        "sdk" to Build.VERSION.SDK_INT,       // nível da API do Android (36 = Android 16)
        "release" to Build.VERSION.RELEASE    // versão "humana", ex.: "16"
      )
    }
  }
}
