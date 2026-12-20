package dev.pedro.divida.p1alarm

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// Ponte JS <-> alarme P1. Formatos em modules/p1-alarm/src/P1Alarm.types.ts.
class P1AlarmModule : Module() {
  private val context: Context
    get() = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("P1Alarm")

    Function("getStatus") {
      mapOf(
        "fullScreenIntent" to P1AlarmScheduler.canFullScreen(context),
        "exactAlarm" to P1AlarmScheduler.canExact(context),
      )
    }

    Function("schedule") { id: String, taskId: String, title: String, fireAt: Double ->
      P1AlarmScheduler.schedule(context, P1AlarmStore.Entry(id, taskId, title, fireAt.toLong()))
    }

    Function("cancel") { id: String -> P1AlarmScheduler.cancel(context, id) }

    Function("cancelAll") { P1AlarmScheduler.cancelAll(context) }

    // Abre o ajuste certo: "fullScreenIntent" ou "exactAlarm".
    Function("openSettings") { kind: String ->
      val pkg = Uri.parse("package:${context.packageName}")
      val action = when {
        kind == "fullScreenIntent" && Build.VERSION.SDK_INT >= 34 ->
          Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT
        kind == "exactAlarm" && Build.VERSION.SDK_INT >= 31 ->
          Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM
        else -> Settings.ACTION_APPLICATION_DETAILS_SETTINGS
      }
      val intent = Intent(action, pkg).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      (appContext.currentActivity ?: context).startActivity(intent)
    }
  }
}
