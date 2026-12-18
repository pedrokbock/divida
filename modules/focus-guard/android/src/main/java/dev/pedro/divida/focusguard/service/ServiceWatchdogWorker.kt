package dev.pedro.divida.focusguard.service

import android.content.Context
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import dev.pedro.divida.focusguard.guard.GuardPrefs
import java.util.concurrent.TimeUnit

/**
 * Cão de guarda: tarefa periódica do WorkManager (mínimo de 15 min, regra do
 * Android) que religa o serviço se ele deveria estar ligado e morreu. O
 * WorkManager sobrevive a reinício e à morte do processo.
 *
 * Limite conhecido: no Android 12+ iniciar serviço em primeiro plano a partir
 * do segundo plano é proibido, salvo exceções. A exceção que nos serve é o app
 * estar fora da otimização de bateria; sem ela o início falha e vira um
 * service_stopped com reason "start_not_allowed" no log.
 *
 * Achou o serviço morto: se religar, o onCreate do serviço registra o intervalo
 * desligado pelo batimento; se não conseguir, FocusGuardService.start abre a
 * causa service_dead e mostra a notificação "Bloqueio desligado" na hora.
 */
class ServiceWatchdogWorker(context: Context, params: WorkerParameters) : Worker(context, params) {
  override fun doWork(): Result {
    val context = applicationContext
    if (GuardPrefs.isServiceEnabled(context) && !FocusGuardService.isRunning) {
      FocusGuardService.start(context, "watchdog")
    }
    return Result.success()
  }

  companion object {
    private const val WORK_NAME = "focus_guard_watchdog"

    fun schedule(context: Context) {
      val request = PeriodicWorkRequestBuilder<ServiceWatchdogWorker>(15, TimeUnit.MINUTES).build()
      WorkManager.getInstance(context)
        .enqueueUniquePeriodicWork(WORK_NAME, ExistingPeriodicWorkPolicy.KEEP, request)
    }

    fun cancel(context: Context) {
      WorkManager.getInstance(context).cancelUniqueWork(WORK_NAME)
    }
  }
}
