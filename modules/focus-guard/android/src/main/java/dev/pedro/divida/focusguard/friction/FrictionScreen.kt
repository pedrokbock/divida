package dev.pedro.divida.focusguard.friction

import android.content.Context
import android.content.Intent
import dev.pedro.divida.focusguard.block.BlockScreen

/** Porta de entrada da tela de atrito, usada pelo FocusGuardService. */
object FrictionScreen {
  fun show(context: Context, packageName: String, delayMs: Long) {
    val intent = Intent(context, FrictionActivity::class.java)
      .putExtra(FrictionActivity.EXTRA_PACKAGE, packageName)
      .putExtra(FrictionActivity.EXTRA_DELAY_MS, delayMs)
    BlockScreen.launch(context, intent, "friction_screen")
  }
}
