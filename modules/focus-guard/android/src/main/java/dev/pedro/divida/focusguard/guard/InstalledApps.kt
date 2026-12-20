package dev.pedro.divida.focusguard.guard

import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.os.Build
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.drawable.Drawable
import android.util.Base64
import java.io.ByteArrayOutputStream

// Apps que aparecem na gaveta do celular, pra tela Controle de uso escolher o
// que bloquear. Precisa do <queries> do manifesto (Android 11+): sem ele o
// sistema só devolve o próprio app.
object InstalledApps {
  data class App(
    val packageName: String,
    val label: String,
    val iconBase64: String?,
    // ApplicationInfo.category (GAME=0, VIDEO=2, SOCIAL=4, MAPS=6, PRODUCTIVITY=7...); -1 = o app não declarou.
    val category: Int = -1,
  )

  private const val ICON_PX = 96

  fun list(context: Context): List<App> {
    val pm = context.packageManager
    val launcher = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
    // Tela inicial (launcher) fica de fora: bloquear ela prenderia o celular.
    val home = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
    val homePackages = pm.queryIntentActivities(home, 0).map { it.activityInfo.packageName }.toSet()

    return pm.queryIntentActivities(launcher, 0)
      .map { it.activityInfo }
      .filter { it.packageName != context.packageName && it.packageName !in homePackages }
      .distinctBy { it.packageName }
      .map { info ->
        App(
          packageName = info.packageName,
          label = info.loadLabel(pm).toString(),
          iconBase64 = runCatching { encodeIcon(info.loadIcon(pm)) }.getOrNull(),
          category = categoryOf(info.applicationInfo),
        )
      }
      .sortedBy { it.label.lowercase() }
  }

  /** Categoria que o app declarou (Android 8+); jogo antigo só marca a flag, tratada como GAME. */
  @Suppress("DEPRECATION")
  fun categoryOf(info: ApplicationInfo): Int {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && info.category != ApplicationInfo.CATEGORY_UNDEFINED) {
      return info.category
    }
    return if ((info.flags and ApplicationInfo.FLAG_IS_GAME) != 0) 0 else -1
  }

  /** Só pacote e categoria, sem ícone: rápido, pro snapshot reler as categorias a cada gravação. */
  fun listCategories(context: Context): List<Pair<String, Int>> {
    val pm = context.packageManager
    val launcher = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
    return pm.queryIntentActivities(launcher, 0)
      .map { it.activityInfo }
      .filter { it.packageName != context.packageName }
      .distinctBy { it.packageName }
      .map { it.packageName to categoryOf(it.applicationInfo) }
  }

  /**
   * Pacote -> nome dos apps com ícone na gaveta, sem o Dívida e sem a tela
   * inicial (aba Uso: some serviço de sistema sem ícone). Sem ícones: rápido.
   */
  fun launchableLabels(context: Context): Map<String, String> {
    val pm = context.packageManager
    val launcher = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
    val home = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
    val homePackages = pm.queryIntentActivities(home, 0).map { it.activityInfo.packageName }.toSet()
    val out = LinkedHashMap<String, String>()
    for (info in pm.queryIntentActivities(launcher, 0).map { it.activityInfo }) {
      if (info.packageName == context.packageName || info.packageName in homePackages) continue
      if (info.packageName in out) continue
      out[info.packageName] = runCatching { info.loadLabel(pm).toString() }.getOrDefault(info.packageName)
    }
    return out
  }

  private fun encodeIcon(drawable: Drawable): String {
    val bitmap = Bitmap.createBitmap(ICON_PX, ICON_PX, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bitmap)
    drawable.setBounds(0, 0, ICON_PX, ICON_PX)
    drawable.draw(canvas)
    val out = ByteArrayOutputStream()
    bitmap.compress(Bitmap.CompressFormat.PNG, 100, out)
    bitmap.recycle()
    return Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
  }
}
