package dev.pedro.divida.focusguard.guard

import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.drawable.Drawable
import android.util.Base64
import java.io.ByteArrayOutputStream

// Apps que aparecem na gaveta do celular, pra tela Controle de uso escolher o
// que bloquear. Precisa do <queries> do manifesto (Android 11+): sem ele o
// sistema só devolve o próprio app.
object InstalledApps {
  data class App(val packageName: String, val label: String, val iconBase64: String?)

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
        )
      }
      .sortedBy { it.label.lowercase() }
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
