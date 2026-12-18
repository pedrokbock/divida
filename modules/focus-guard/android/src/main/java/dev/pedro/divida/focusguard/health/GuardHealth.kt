package dev.pedro.divida.focusguard.health

import android.content.Context
import dev.pedro.divida.focusguard.guard.GuardEventLog
import dev.pedro.divida.focusguard.guard.Permissions
import org.json.JSONObject

/**
 * Saúde do bloqueio: abre e fecha causas de "bloqueio desligado", registra
 * guard_off / guard_on no log de guarda e mostra ou tira a notificação.
 *
 * O Kotlin só registra os intervalos; quem decide se um intervalo vira dívida
 * é o rules-engine no JS (absence.ts). O estado fica em SharedPreferences pra
 * sobreviver à morte do processo; um lock só, porque serviço, WorkManager e a
 * ponte do JS chamam de threads diferentes.
 *
 * Eventos:
 * - guard_off {cause, since}: a causa abriu; since = início (relógio de parede).
 * - guard_on {cause, since, from, offMs, rebooted, screenOnMs?}: fechou. since
 *   repete o do guard_off (chave do intervalo); from/offMs vêm do relógio
 *   monotônico (OffWindows) e screenOnMs é o tempo de tela ligada na janela.
 */
object GuardHealth {
  private const val PREFS = "focus_guard_health"
  private const val KEY_STATE = "state"
  private val lock = Any()

  private fun prefs(context: Context) =
    context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  private fun load(context: Context): HealthState =
    HealthState.parse(prefs(context).getString(KEY_STATE, null))

  private fun save(context: Context, state: HealthState) {
    prefs(context).edit().putString(KEY_STATE, state.toJson().toString()).commit()
  }

  /** Causas abertas agora (pra tela de saúde). */
  fun openCauses(context: Context): Map<String, OffEntry> = synchronized(lock) { load(context).open }

  fun markOff(context: Context, cause: String, since: ClockMark, notify: Boolean) {
    val result = synchronized(lock) {
      val r = load(context).markOff(cause, since, notify)
      if (r.opened || r.notify) save(context, r.state)
      r
    }
    if (result.opened) {
      GuardEventLog.record(
        context,
        "guard_off",
        JSONObject().put("cause", cause).put("since", since.wall).toString(),
      )
    }
    if (result.notify) GuardAlerts.show(context, cause)
  }

  fun markOn(context: Context, cause: String) {
    val closed = synchronized(lock) {
      val r = load(context).markOn(cause)
      if (r.closed != null) save(context, r.state)
      r.closed
    } ?: return
    val now = Clocks.now(context)
    val window = OffWindows.compute(closed.since, now)
    val meta = JSONObject()
      .put("cause", cause)
      .put("since", closed.since.wall)
      .put("from", window.from)
      .put("offMs", window.offMs)
      .put("rebooted", window.rebooted)
    ScreenUsage.interactiveMs(context, window.from, now.wall)?.let { meta.put("screenOnMs", it) }
    GuardEventLog.record(context, "guard_on", meta.toString())
    GuardAlerts.cancel(context, cause)
  }

  /**
   * Confere as permissões vigiadas. Só a passagem de concedida para revogada
   * abre causa (e notifica); voltar a conceder fecha. Também registra o antigo
   * permission_missing, que o diagnóstico e o relatório já entendem.
   */
  fun checkPermissions(context: Context) {
    val current = mapOf(
      "usageAccess" to Permissions.hasUsageAccess(context),
      "overlay" to Permissions.hasOverlay(context),
      "accessibility" to Permissions.hasAccessibility(context),
    )
    val changes = synchronized(lock) {
      val initial = load(context)
      var state = initial
      val list = mutableListOf<Pair<String, PermissionChange>>()
      for ((name, granted) in current) {
        val (next, change) = state.observePermission(name, granted)
        state = next
        list += name to change
      }
      // A cada 30 s: só escreve no disco quando algo mudou.
      if (state != initial) save(context, state)
      list
    }
    for ((name, change) in changes) {
      val cause = OffCause.PERMISSIONS[name] ?: continue
      when (change) {
        PermissionChange.REVOKED -> {
          GuardEventLog.record(context, "permission_missing", JSONObject().put("permission", name).toString())
          markOff(context, cause, Clocks.now(context), notify = true)
        }
        PermissionChange.RESTORED -> markOn(context, cause)
        else -> Unit
      }
    }
  }
}
