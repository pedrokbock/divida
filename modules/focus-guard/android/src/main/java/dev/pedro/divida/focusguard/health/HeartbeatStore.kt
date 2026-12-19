package dev.pedro.divida.focusguard.health

import android.content.Context
import android.util.Log
import dev.pedro.divida.focusguard.guard.GuardEventLog
import dev.pedro.divida.focusguard.guard.GuardFiles
import java.io.File

/**
 * Batimento do serviço: <filesDir>/guard/heartbeat.json com o último instante
 * em que ele estava vivo ([ClockMark]), regravado a cada ~1 min.
 *
 * Arquivo presente = o serviço estava rodando. A parada limpa (onDestroy) apaga
 * o arquivo; se ele ainda existe quando o serviço sobe, o serviço morreu sem
 * aviso e o batimento diz desde quando. O JS também lê (getHealth) pra mostrar
 * o último batimento na tela de saúde.
 */
object HeartbeatStore {
  private val lock = Any()

  private fun file(context: Context): File = File(GuardFiles.dir(context), "heartbeat.json")

  fun read(context: Context): ClockMark? = synchronized(lock) {
    val f = file(context)
    if (!f.exists()) return null
    try {
      ClockMark.parse(f.readText(Charsets.UTF_8))
    } catch (e: Exception) {
      null
    }
  }

  /** Gravação atômica (tmp + rename): quem lê nunca vê o arquivo pela metade. */
  fun write(context: Context, mark: ClockMark) = synchronized(lock) {
    try {
      val f = file(context)
      val tmp = File(f.parentFile, f.name + ".tmp")
      tmp.writeText(mark.toJson().toString(), Charsets.UTF_8)
      if (!tmp.renameTo(f)) {
        f.delete()
        tmp.renameTo(f)
      }
    } catch (e: Exception) {
      Log.w(GuardEventLog.LOG_TAG, "falha ao gravar o batimento", e)
    }
  }

  fun clear(context: Context) = synchronized(lock) {
    try {
      file(context).delete()
    } catch (_: Exception) {
    }
  }
}
