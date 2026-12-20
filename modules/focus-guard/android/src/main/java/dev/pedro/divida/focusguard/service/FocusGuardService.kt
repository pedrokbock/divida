package dev.pedro.divida.focusguard.service

import android.app.ForegroundServiceStartNotAllowedException
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.os.SystemClock
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import dev.pedro.divida.focusguard.R
import dev.pedro.divida.focusguard.block.BlockScreen
import dev.pedro.divida.focusguard.friction.FrictionPolicy
import dev.pedro.divida.focusguard.friction.FrictionPrefs
import dev.pedro.divida.focusguard.friction.FrictionScreen
import dev.pedro.divida.focusguard.guard.ForegroundAppDetector
import dev.pedro.divida.focusguard.guard.GuardEventLog
import dev.pedro.divida.focusguard.guard.GuardPrefs
import dev.pedro.divida.focusguard.health.Clocks
import dev.pedro.divida.focusguard.health.GuardAlerts
import dev.pedro.divida.focusguard.health.GuardHealth
import dev.pedro.divida.focusguard.health.HeartbeatStore
import dev.pedro.divida.focusguard.health.OffCause
import dev.pedro.divida.focusguard.guard.Permissions
import dev.pedro.divida.focusguard.guard.TimeLimitGate
import dev.pedro.divida.focusguard.guard.TimeLimitPolicy
import dev.pedro.divida.focusguard.timeline.TimelineParser
import dev.pedro.divida.focusguard.timeline.TimelineStore
import org.json.JSONObject

/**
 * Serviço em primeiro plano que aplica o bloqueio de apps inteiros.
 *
 * Fica vivo com uma notificação fixa discreta e, enquanto a tela está ligada,
 * a cada ~500 ms pergunta qual app está na frente (UsageStats) e qual entrada
 * da timeline vale agora. Se o app está em blockedPackages, abre a tela de
 * bloqueio; se só está em watchedPackages (sem dívida) e não foi liberado há
 * pouco, abre a tela de atrito (FrictionPolicy decide). Com a tela desligada a thread dorme até a tela ligar de novo, pra
 * não gastar bateria.
 *
 * Tipo specialUse (Android 14+): nenhum dos tipos padrão (dataSync, location...)
 * descreve "vigiar o app da frente"; o motivo vai na propriedade
 * PROPERTY_SPECIAL_USE_FGS_SUBTYPE do manifesto.
 *
 * START_STICKY: se o Android matar o processo, ele recria o serviço quando der.
 * Além disso o BootReceiver e o ServiceWatchdogWorker religam o serviço.
 */
class FocusGuardService : Service() {
  private lateinit var detector: ForegroundAppDetector
  private lateinit var power: PowerManager
  private var worker: Thread? = null
  @Volatile private var running = false

  // Debounce das telas de bloqueio e atrito: não reabre a mesma tela pro mesmo pacote em loop.
  private var lastShownKey: String? = null
  private var lastShownAt = 0L
  private var lastHeartbeatAt = 0L
  private var lastPermissionCheckAt = 0L

  private val screenReceiver = object : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
      // Tela ligou ou desligou: acorda a thread pra ela decidir se trabalha ou dorme.
      poke()
    }
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    detector = ForegroundAppDetector(this)
    power = getSystemService(Context.POWER_SERVICE) as PowerManager

    // Batimento ainda gravado = o serviço morreu sem passar pelo onDestroy.
    val previous = HeartbeatStore.read(this)
    val meta = JSONObject().put("sdk", Build.VERSION.SDK_INT)
    if (previous != null) {
      meta.put("recovered", true)
        .put("lastHeartbeat", previous.wall)
        .put("gapMs", System.currentTimeMillis() - previous.wall)
      // Desligado desde o último batimento; fecha no onStartCommand, quando o
      // serviço volta de fato ao primeiro plano.
      GuardHealth.markOff(this, OffCause.SERVICE_DEAD, previous, notify = false)
    }
    GuardEventLog.record(this, "service_started", meta.toString())
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    // startForeground precisa vir em até ~5 s depois do startForegroundService.
    try {
      goForeground()
    } catch (e: Exception) {
      GuardEventLog.record(
        this,
        "service_stopped",
        JSONObject().put("reason", "start_foreground_failed").put("error", e.javaClass.simpleName).toString(),
      )
      GuardHealth.markOff(this, OffCause.SERVICE_DEAD, HeartbeatStore.read(this) ?: Clocks.now(this), notify = true)
      stopSelf()
      return START_NOT_STICKY
    }
    isRunning = true
    // Bloqueio de volta: fecha as causas do serviço (guard_on) e tira a notificação.
    GuardHealth.markOn(this, OffCause.SERVICE_DEAD)
    GuardHealth.markOn(this, OffCause.SERVICE_STOPPED)
    startLoop()
    return START_STICKY
  }

  override fun onDestroy() {
    running = false
    poke()
    try {
      unregisterReceiver(screenReceiver)
    } catch (_: Exception) {
    }
    isRunning = false
    // Parada passando pelo onDestroy: apaga o batimento pra não contar como "morreu"
    // de novo no próximo início; a ausência, se houver, já fica registrada aqui.
    HeartbeatStore.clear(this)
    GuardEventLog.record(this, "service_stopped", JSONObject().put("reason", "destroyed").toString())
    if (GuardPrefs.isServiceEnabled(this)) {
      // O usuário não pediu pra parar: o sistema derrubou o serviço.
      GuardHealth.markOff(this, OffCause.SERVICE_DEAD, Clocks.now(this), notify = true)
    }
    super.onDestroy()
  }

  private fun goForeground() {
    val notification = buildNotification()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
    } else {
      startForeground(NOTIFICATION_ID, notification)
    }
  }

  private fun startLoop() {
    if (running) return
    running = true
    val filter = IntentFilter().apply {
      addAction(Intent.ACTION_SCREEN_ON)
      addAction(Intent.ACTION_SCREEN_OFF)
    }
    ContextCompat.registerReceiver(this, screenReceiver, filter, ContextCompat.RECEIVER_NOT_EXPORTED)
    worker = Thread({ loop() }, "FocusGuardLoop").apply {
      isDaemon = true
      start()
    }
  }

  private fun loop() {
    while (running) {
      if (!power.isInteractive) {
        // Tela desligada: dorme até o screenReceiver acordar (ou 60 s, por garantia).
        heartbeat()
        waitFor(SCREEN_OFF_WAIT_MS)
        continue
      }
      try {
        tick()
      } catch (e: Exception) {
        // Um erro numa checagem não pode matar o serviço: anota no Logcat e segue.
        Log.w(GuardEventLog.LOG_TAG, "erro na checagem", e)
        waitFor(ERROR_BACKOFF_MS)
      }
      waitFor(TICK_MS)
    }
  }

  private fun tick() {
    val now = System.currentTimeMillis()
    heartbeat()
    checkPermissions(now)

    // Falha aberta: sem snapshot válido não há bloqueio nem atrito.
    val timeline = TimelineStore.current(this) ?: return
    val picked = TimelineParser.pickEntry(timeline.entries, now) ?: return
    if (picked.blockedPackages.isEmpty() && picked.watchedPackages.isEmpty() && picked.timeLimits.isEmpty()) return
    val foreground = detector.current(now) ?: return
    // Limite de tempo por dia (ADR 0017): só mede o uso se o app da frente entra em algum limite.
    val entry = TimeLimitGate.effective(this, picked, now, onlyPackage = foreground)
    if (entry.blockedPackages.isEmpty() && entry.watchedPackages.isEmpty()) return

    val decision = FrictionPolicy.decide(
      entry = entry,
      foreground = foreground,
      releasedAt = FrictionPrefs.releasedAt(this, foreground),
      now = now,
      graceMs = timeline.friction.graceMs,
    )
    if (decision == FrictionPolicy.Decision.NONE) return

    val key = "$decision:$foreground"
    val elapsed = SystemClock.elapsedRealtime()
    if (key == lastShownKey && elapsed - lastShownAt < BLOCK_DEBOUNCE_MS) return
    lastShownKey = key
    lastShownAt = elapsed

    if (decision == FrictionPolicy.Decision.BLOCK) {
      val hit = if (entry.overdue.isEmpty()) TimeLimitPolicy.hitFor(entry, foreground) else null
      BlockScreen.show(this, "app", entry.overdue, foreground, hit)
      val meta = JSONObject().put("package", foreground).put("overdue", entry.overdue.size)
      if (hit != null) meta.put("limit", hit.id)
      GuardEventLog.record(this, "blocked_app", meta.toString())
    } else {
      // friction_shown é registrado pela própria tela, quando ela abre de fato.
      FrictionScreen.show(this, foreground, timeline.friction.delayMs)
    }
  }

  /**
   * A cada 30 s confere as permissões essenciais. Revogar abre uma causa de
   * bloqueio desligado e notifica na hora; registra só a mudança, não cada checagem.
   */
  private fun checkPermissions(now: Long) {
    if (now - lastPermissionCheckAt < PERMISSION_CHECK_MS && lastPermissionCheckAt != 0L) return
    lastPermissionCheckAt = now
    GuardHealth.checkPermissions(this)
  }

  /** Batimento (~1 min): prova de vida usada pra medir quanto tempo o serviço ficou morto. */
  private fun heartbeat() {
    val now = System.currentTimeMillis()
    if (now - lastHeartbeatAt < HEARTBEAT_MS) return
    lastHeartbeatAt = now
    HeartbeatStore.write(this, Clocks.now(this))
  }

  private fun waitFor(ms: Long) {
    synchronized(lock) {
      try {
        lock.wait(ms)
      } catch (_: InterruptedException) {
      }
    }
  }

  private fun buildNotification(): Notification {
    val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val channel = NotificationChannel(CHANNEL_ID, "Proteção do foco", NotificationManager.IMPORTANCE_LOW)
      channel.description = "Notificação fixa enquanto o Dívida vigia os vídeos curtos"
      channel.setShowBadge(false)
      manager.createNotificationChannel(channel)
    }
    val launch = packageManager.getLaunchIntentForPackage(packageName)
    val content = launch?.let {
      PendingIntent.getActivity(this, 0, it, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    }
    return NotificationCompat.Builder(this, CHANNEL_ID)
      .setSmallIcon(R.drawable.focus_guard_ic_shield)
      .setContentTitle("Dívida protegendo seu foco")
      .setOngoing(true)
      .setSilent(true)
      .setShowWhen(false)
      .setPriority(NotificationCompat.PRIORITY_LOW)
      .setCategory(NotificationCompat.CATEGORY_SERVICE)
      .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
      .setContentIntent(content)
      .build()
  }

  companion object {
    private const val CHANNEL_ID = "focus_guard"
    private const val NOTIFICATION_ID = 4201
    private const val TICK_MS = 500L
    private const val SCREEN_OFF_WAIT_MS = 60_000L
    private const val ERROR_BACKOFF_MS = 5_000L
    private const val BLOCK_DEBOUNCE_MS = 2_000L
    private const val HEARTBEAT_MS = 60_000L
    private const val PERMISSION_CHECK_MS = 30_000L

    private val lock = Object()

    /** true enquanto o serviço está ativo neste processo. */
    @Volatile var isRunning = false
      private set

    /** Acorda a thread de checagem agora (timeline mudou, tela ligou...). */
    fun poke() {
      synchronized(lock) { lock.notifyAll() }
    }

    /**
     * Liga o serviço e lembra que ele deve ficar ligado. [source] vai pro log
     * ("js", "boot", "watchdog"). Devolve false se o Android recusou o início
     * (restrição de iniciar serviço em primeiro plano a partir do segundo plano).
     */
    fun start(context: Context, source: String): Boolean {
      GuardPrefs.setServiceEnabled(context, true)
      ServiceWatchdogWorker.schedule(context)
      return try {
        ContextCompat.startForegroundService(context, Intent(context, FocusGuardService::class.java))
        true
      } catch (e: Exception) {
        val notAllowed = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
          e is ForegroundServiceStartNotAllowedException
        GuardEventLog.record(context, "service_stopped", JSONObject()
          .put("reason", if (notAllowed) "start_not_allowed" else "start_failed")
          .put("source", source)
          .put("error", e.javaClass.simpleName)
          .toString())
        // Não conseguiu religar: bloqueio desligado, avisa na hora.
        GuardHealth.markOff(
          context,
          OffCause.SERVICE_DEAD,
          HeartbeatStore.read(context) ?: Clocks.now(context),
          notify = true,
        )
        false
      }
    }

    /**
     * Desliga o serviço e o religamento automático. Parar de propósito também é
     * bloqueio desligado (conta pra dívida por ausência), mas não notifica.
     */
    fun stop(context: Context) {
      GuardPrefs.setServiceEnabled(context, false)
      ServiceWatchdogWorker.cancel(context)
      GuardHealth.markOff(context, OffCause.SERVICE_STOPPED, Clocks.now(context), notify = false)
      GuardAlerts.cancel(context, OffCause.SERVICE_DEAD)
      context.stopService(Intent(context, FocusGuardService::class.java))
    }

    /** Releitura da timeline: invalida o cache e acorda o serviço. */
    fun timelineChanged() {
      TimelineStore.invalidate()
      poke()
    }
  }
}
