package dev.pedro.divida.focusguard.health

import org.json.JSONObject

/** Causas de bloqueio desligado (GuardOffCause em FocusGuard.types.ts). */
object OffCause {
  /** O serviço morreu (o Android matou ou não deixou religar). */
  const val SERVICE_DEAD = "service_dead"
  /** O usuário parou o serviço pelo app. Conta como ausência, mas não notifica. */
  const val SERVICE_STOPPED = "service_stopped"
  const val PERMISSION_USAGE = "permission_usageAccess"
  const val PERMISSION_OVERLAY = "permission_overlay"
  const val PERMISSION_ACCESSIBILITY = "permission_accessibility"

  /** Permissões vigiadas pelo serviço: nome no PermissionStatus → causa. */
  val PERMISSIONS: Map<String, String> = linkedMapOf(
    "usageAccess" to PERMISSION_USAGE,
    "overlay" to PERMISSION_OVERLAY,
    "accessibility" to PERMISSION_ACCESSIBILITY,
  )
}

/** Uma causa em aberto: desde quando e se a notificação já saiu. */
data class OffEntry(val since: ClockMark, val notified: Boolean)

/** O que mudou numa permissão desde a última checagem. */
enum class PermissionChange { NONE, BASELINE, REVOKED, RESTORED }

/**
 * Estado persistente da saúde do bloqueio: causas em aberto e o último estado
 * visto de cada permissão vigiada. Imutável; cada transição devolve um novo
 * estado e o efeito a aplicar (registrar evento, notificar). Lógica pura.
 */
data class HealthState(
  val open: Map<String, OffEntry> = emptyMap(),
  val permissions: Map<String, Boolean> = emptyMap(),
) {
  /** Resultado de [markOff]: [opened] = causa nova (registrar guard_off); [notify] = mostrar a notificação agora. */
  data class OffResult(val state: HealthState, val opened: Boolean, val notify: Boolean)

  /** Resultado de [markOn]: [closed] é a entrada que estava aberta (registrar guard_on), ou null. */
  data class OnResult(val state: HealthState, val closed: OffEntry?)

  /**
   * Abre a causa, se ainda não estiver aberta. Notifica uma vez por causa até
   * ela fechar: abrir de novo uma causa já aberta não repete a notificação, mas
   * pode promovê-la (aberta sem notificar e agora com [notify]).
   */
  fun markOff(cause: String, since: ClockMark, notify: Boolean): OffResult {
    val current = open[cause]
    if (current == null) {
      val next = copy(open = open + (cause to OffEntry(since, notified = notify)))
      return OffResult(next, opened = true, notify = notify)
    }
    if (notify && !current.notified) {
      val next = copy(open = open + (cause to current.copy(notified = true)))
      return OffResult(next, opened = false, notify = true)
    }
    return OffResult(this, opened = false, notify = false)
  }

  fun markOn(cause: String): OnResult {
    val current = open[cause] ?: return OnResult(this, null)
    return OnResult(copy(open = open - cause), current)
  }

  /**
   * Compara a permissão com o último estado visto. A primeira observação só
   * guarda a referência (BASELINE): permissão que nunca foi dada é passo do
   * onboarding, não revogação.
   */
  fun observePermission(name: String, granted: Boolean): Pair<HealthState, PermissionChange> {
    val previous = permissions[name]
    val next = if (previous == granted) this else copy(permissions = permissions + (name to granted))
    val change = when {
      previous == null -> PermissionChange.BASELINE
      previous && !granted -> PermissionChange.REVOKED
      !previous && granted -> PermissionChange.RESTORED
      else -> PermissionChange.NONE
    }
    return next to change
  }

  fun toJson(): JSONObject {
    val openJson = JSONObject()
    for ((cause, entry) in open) {
      openJson.put(cause, JSONObject().put("since", entry.since.toJson()).put("notified", entry.notified))
    }
    val permsJson = JSONObject()
    for ((name, granted) in permissions) permsJson.put(name, granted)
    return JSONObject().put("open", openJson).put("permissions", permsJson)
  }

  companion object {
    /** Texto corrompido ou ausente vira estado vazio (falha aberta: no pior caso perde uma notificação). */
    fun parse(text: String?): HealthState {
      if (text.isNullOrBlank()) return HealthState()
      return try {
        val json = JSONObject(text)
        val open = mutableMapOf<String, OffEntry>()
        json.optJSONObject("open")?.let { obj ->
          for (cause in obj.keys()) {
            val entry = obj.optJSONObject(cause) ?: continue
            val since = ClockMark.fromJson(entry.optJSONObject("since")) ?: continue
            open[cause] = OffEntry(since, entry.optBoolean("notified", false))
          }
        }
        val permissions = mutableMapOf<String, Boolean>()
        json.optJSONObject("permissions")?.let { obj ->
          for (name in obj.keys()) permissions[name] = obj.optBoolean(name, false)
        }
        HealthState(open, permissions)
      } catch (e: Exception) {
        HealthState()
      }
    }
  }
}
