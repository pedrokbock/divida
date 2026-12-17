package dev.pedro.divida.focusguard.guard

import android.content.Context
import java.io.File

// Arquivos compartilhados entre o JS e o Kotlin ficam em <filesDir>/guard/.
object GuardFiles {
  fun dir(context: Context): File {
    val dir = File(context.filesDir, "guard")
    if (!dir.exists()) dir.mkdirs()
    return dir
  }

  /** Snapshot da timeline gravado pelo JS (docs/timeline-snapshot.md). */
  fun timeline(context: Context): File = File(dir(context), "timeline.json")

  /** Log de eventos de guarda em JSON lines. */
  fun events(context: Context): File = File(dir(context), "events.jsonl")
}
