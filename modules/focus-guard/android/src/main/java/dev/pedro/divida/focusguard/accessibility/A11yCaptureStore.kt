package dev.pedro.divida.focusguard.accessibility

import android.content.Context
import android.util.Log
import dev.pedro.divida.focusguard.guard.GuardFiles
import java.io.File

// Capturas de tela do modo diagnóstico em <filesDir>/guard/a11y-capturas/.
// Formato e limites em A11yCaptures. Gravação atômica (temporário + rename).
// Falhar aqui nunca derruba o serviço: só registra no Logcat.
object A11yCaptureStore {
  private const val DIR = "a11y-capturas"
  private const val TAG = "DividaA11yCaptura"
  private val lock = Any()

  data class Info(val name: String, val at: Long, val target: String?, val sizeBytes: Long)

  fun dir(context: Context): File {
    val dir = File(GuardFiles.dir(context), DIR)
    if (!dir.exists()) dir.mkdirs()
    return dir
  }

  // Grava e devolve o nome do arquivo, ou null se falhou.
  fun save(context: Context, at: Long, target: String, json: String): String? {
    synchronized(lock) {
      return try {
        val dir = dir(context)
        val bytes = json.toByteArray(Charsets.UTF_8)
        val existing = files(dir).map { A11yCaptures.StoredFile(it.name, it.length()) }
        for (old in A11yCaptures.toDelete(existing, bytes.size.toLong())) File(dir, old).delete()
        val name = A11yCaptures.fileName(at, target)
        val tmp = File(dir, "$name.tmp")
        tmp.writeBytes(bytes)
        val dest = File(dir, name)
        if (tmp.renameTo(dest) || (dest.delete() && tmp.renameTo(dest))) {
          name
        } else {
          tmp.delete()
          null
        }
      } catch (e: Exception) {
        Log.w(TAG, "falha ao salvar captura", e)
        null
      }
    }
  }

  // Mais nova primeiro.
  fun list(context: Context): List<Info> {
    synchronized(lock) {
      return files(dir(context)).sortedByDescending { it.name }.map {
        Info(it.name, it.lastModified(), A11yCaptures.targetOf(it.name), it.length())
      }
    }
  }

  fun read(context: Context, name: String): String? {
    if (!A11yCaptures.isValidName(name)) return null
    synchronized(lock) {
      val f = File(dir(context), name)
      return if (f.isFile) f.readText(Charsets.UTF_8) else null
    }
  }

  // Apaga todas (e temporários perdidos) e devolve quantas capturas apagou.
  fun clear(context: Context): Int {
    synchronized(lock) {
      var n = 0
      dir(context).listFiles()?.forEach { f ->
        if (!f.isFile) return@forEach
        if (A11yCaptures.isValidName(f.name)) {
          if (f.delete()) n++
        } else if (f.name.endsWith(".tmp")) {
          f.delete()
        }
      }
      return n
    }
  }

  private fun files(dir: File): List<File> =
    dir.listFiles()?.filter { it.isFile && A11yCaptures.isValidName(it.name) } ?: emptyList()
}
