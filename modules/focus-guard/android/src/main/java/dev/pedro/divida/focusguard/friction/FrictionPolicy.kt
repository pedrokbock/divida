package dev.pedro.divida.focusguard.friction

import dev.pedro.divida.focusguard.timeline.TimelineEntry

/**
 * Decisão pura do que fazer com o app da frente (PROJETO.md, seções 3.2 e 3.6).
 * Não toca em Context, pra ser testada na JVM (FrictionPolicyTest).
 *
 * Ordem: bloqueio tem prioridade sobre o atrito; sem entrada válida na timeline
 * não faz nada (falha aberta).
 */
object FrictionPolicy {
  enum class Decision { NONE, BLOCK, FRICTION }

  /**
   * [releasedAt]: quando o usuário seguiu pelo atrito neste app (epoch ms), ou
   * null se nunca. A liberação vale de [releasedAt] até [releasedAt] + [graceMs].
   * Relógio que voltou pra antes de [releasedAt] invalida a liberação (pergunta de novo).
   */
  fun decide(
    entry: TimelineEntry?,
    foreground: String,
    releasedAt: Long?,
    now: Long,
    graceMs: Long,
  ): Decision {
    if (entry == null) return Decision.NONE
    if (foreground in entry.blockedPackages) return Decision.BLOCK
    if (foreground !in entry.watchedPackages) return Decision.NONE
    return if (isReleased(releasedAt, now, graceMs)) Decision.NONE else Decision.FRICTION
  }

  fun isReleased(releasedAt: Long?, now: Long, graceMs: Long): Boolean {
    if (releasedAt == null) return false
    val elapsed = now - releasedAt
    return elapsed in 0 until graceMs
  }

  /** Nome mostrado na tela de atrito. Sem <queries> no manifesto o Android não dá o rótulo de outro app. */
  fun appName(packageName: String): String = when (packageName) {
    "com.zhiliaoapp.musically" -> "o TikTok"
    "com.kwai.video" -> "o Kwai"
    else -> "este app"
  }

  /** Motivo digitado: sem espaço nas pontas, no máximo [MAX_REASON_LENGTH] caracteres; vazio vira null. */
  fun cleanReason(raw: String?): String? {
    val trimmed = raw?.trim().orEmpty()
    if (trimmed.isEmpty()) return null
    return trimmed.take(MAX_REASON_LENGTH)
  }

  const val MAX_REASON_LENGTH = 200
}
