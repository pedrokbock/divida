package dev.pedro.divida.focusguard.guard

import android.Manifest
import android.app.AppOpsManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.os.Process
import android.provider.Settings
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat

/**
 * Checa as permissões especiais do bloqueio e abre a tela de ajustes certa
 * de cada uma. Todas são concedidas pelo usuário nos ajustes do Android, não
 * por diálogo comum, por isso o app só consegue checar e levar até a tela.
 */
object Permissions {
  /** Classe do serviço de Accessibility (escrito em outra frente, mesmo pacote base). */
  private const val ACCESSIBILITY_SERVICE_CLASS =
    "dev.pedro.divida.focusguard.accessibility.ShortVideoAccessibilityService"

  /** "Acesso ao uso": permite ler o UsageStatsManager. */
  // unsafeCheckOpNoThrow foi marcado como obsoleto na API 36, mas segue sendo o jeito de ler o modo do AppOps.
  @Suppress("DEPRECATION")
  fun hasUsageAccess(context: Context): Boolean {
    val appOps = context.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
    val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      appOps.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName)
    } else {
      appOps.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName)
    }
    // MODE_DEFAULT: o sistema decide pela permissão declarada (caso raro em alguns aparelhos).
    return if (mode == AppOpsManager.MODE_DEFAULT) {
      context.checkCallingOrSelfPermission(Manifest.permission.PACKAGE_USAGE_STATS) ==
        PackageManager.PERMISSION_GRANTED
    } else {
      mode == AppOpsManager.MODE_ALLOWED
    }
  }

  /** "Sobrepor a outros apps": sem ela o Android 10+ não deixa o serviço abrir a tela de bloqueio. */
  fun hasOverlay(context: Context): Boolean = Settings.canDrawOverlays(context)

  fun isIgnoringBatteryOptimizations(context: Context): Boolean {
    val pm = context.getSystemService(Context.POWER_SERVICE) as PowerManager
    return pm.isIgnoringBatteryOptimizations(context.packageName)
  }

  fun hasNotifications(context: Context): Boolean {
    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) ==
        PackageManager.PERMISSION_GRANTED
    } else {
      NotificationManagerCompat.from(context).areNotificationsEnabled()
    }
  }

  /** Procura o nosso serviço na lista de serviços de Accessibility ligados. */
  fun hasAccessibility(context: Context): Boolean {
    val enabled = Settings.Secure.getString(
      context.contentResolver,
      Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES,
    ) ?: return false
    return enabled.split(':').any { flat ->
      val component = ComponentName.unflattenFromString(flat.trim()) ?: return@any false
      component.packageName == context.packageName && component.className == ACCESSIBILITY_SERVICE_CLASS
    }
  }

  /** Formato do PermissionStatus do contrato TS. */
  fun status(context: Context): Map<String, Boolean> = mapOf(
    "usageAccess" to hasUsageAccess(context),
    "overlay" to hasOverlay(context),
    "batteryOptimizationIgnored" to isIgnoringBatteryOptimizations(context),
    "notifications" to hasNotifications(context),
    "accessibility" to hasAccessibility(context),
  )

  /**
   * Abre a tela de ajustes da permissão [kind] (PermissionKind do TS). Tenta a
   * tela mais direta primeiro e cai para os detalhes do app se o aparelho não
   * tiver aquela tela.
   */
  fun openSettings(context: Context, kind: String) {
    val pkgUri = Uri.parse("package:${context.packageName}")
    val candidates: List<Intent> = when (kind) {
      "usageAccess" -> listOf(
        Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS, pkgUri),
        Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS),
      )
      "overlay" -> listOf(
        Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, pkgUri),
        Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION),
      )
      "batteryOptimization" -> listOf(
        // Diálogo direto "permitir que o app rode em segundo plano?".
        Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, pkgUri),
        Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS),
      )
      "notifications" -> listOf(
        Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
          .putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName),
      )
      "accessibility" -> listOf(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
      else -> emptyList()
    } + Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, pkgUri)

    for (intent in candidates) {
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      try {
        context.startActivity(intent)
        return
      } catch (e: Exception) {
        // Tela não existe neste aparelho: tenta a próxima.
      }
    }
  }
}
