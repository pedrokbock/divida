package dev.pedro.divida.focusguard.health

import android.content.Context
import android.os.SystemClock
import android.provider.Settings

/** Lê o [ClockMark] de agora no aparelho. */
object Clocks {
  fun now(context: Context): ClockMark = ClockMark(
    wall = System.currentTimeMillis(),
    elapsed = SystemClock.elapsedRealtime(),
    boot = try {
      Settings.Global.getInt(context.contentResolver, Settings.Global.BOOT_COUNT, -1)
    } catch (e: Exception) {
      -1
    },
  )
}
