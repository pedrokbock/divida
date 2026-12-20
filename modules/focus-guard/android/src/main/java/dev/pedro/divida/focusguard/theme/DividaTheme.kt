// GERADO por scripts/gen-tokens.mjs a partir de tokens.json. NÃO editar à mão.
package dev.pedro.divida.focusguard.theme

/**
 * Cores (ARGB), raios (dp), espaçamentos (dp) e durações (ms) do design system
 * Grafite 2. As Activities nativas leem daqui em vez de repetir hex.
 */
object DividaTheme {
  object Dark {
    const val BG: Int = 0xFF111315.toInt()
    const val SURFACE: Int = 0xFF1B1E21.toInt()
    const val SURFACE_RAISED: Int = 0xFF24282C.toInt()
    const val SURFACE_SUNKEN: Int = 0xFF0C0D0F.toInt()
    const val SURFACE_ACTIVE: Int = 0xFF2D3237.toInt()
    const val BORDER: Int = 0xFF2A2F34.toInt()
    const val BORDER_STRONG: Int = 0xFF454B52.toInt()
    const val TEXT: Int = 0xFFF3F4EF.toInt()
    const val TEXT_MUTED: Int = 0xFFA5AAB0.toInt()
    const val TEXT_FAINT: Int = 0xFF6F757C.toInt()
    const val PRIMARY: Int = 0xFFD4F35B.toInt()
    const val ON_PRIMARY: Int = 0xFF12150A.toInt()
    const val PRIMARY_SOFT: Int = 0xFF252E12.toInt()
    const val PRIMARY_INK: Int = 0xFFD4F35B.toInt()
    const val DANGER: Int = 0xFFFF8A4C.toInt()
    const val ON_DANGER: Int = 0xFF1F0E04.toInt()
    const val DANGER_SOFT: Int = 0xFF2D1D12.toInt()
    const val SUCCESS: Int = 0xFF8FD14F.toInt()
    const val SUCCESS_SOFT: Int = 0xFF1D2A14.toInt()
    const val WARNING: Int = 0xFFE8B93C.toInt()
    const val WARNING_SOFT: Int = 0xFF2D2610.toInt()
    const val INFO: Int = 0xFF6CB4F2.toInt()
    const val SCRIM: Int = 0x99000000.toInt()
  }

  object Light {
    const val BG: Int = 0xFFF6F6F2.toInt()
    const val SURFACE: Int = 0xFFFFFFFF.toInt()
    const val SURFACE_RAISED: Int = 0xFFFFFFFF.toInt()
    const val SURFACE_SUNKEN: Int = 0xFFECECE6.toInt()
    const val SURFACE_ACTIVE: Int = 0xFFE3E4DC.toInt()
    const val BORDER: Int = 0xFFDEDFD6.toInt()
    const val BORDER_STRONG: Int = 0xFFB9BBAE.toInt()
    const val TEXT: Int = 0xFF16181A.toInt()
    const val TEXT_MUTED: Int = 0xFF585C61.toInt()
    const val TEXT_FAINT: Int = 0xFF8B8F94.toInt()
    const val PRIMARY: Int = 0xFF4A6B00.toInt()
    const val ON_PRIMARY: Int = 0xFFFFFFFF.toInt()
    const val PRIMARY_SOFT: Int = 0xFFE6F2BD.toInt()
    const val PRIMARY_INK: Int = 0xFF3E5B00.toInt()
    const val DANGER: Int = 0xFFB04510.toInt()
    const val ON_DANGER: Int = 0xFFFFFFFF.toInt()
    const val DANGER_SOFT: Int = 0xFFFDE9DC.toInt()
    const val SUCCESS: Int = 0xFF2F7A1F.toInt()
    const val SUCCESS_SOFT: Int = 0xFFE4F3D6.toInt()
    const val WARNING: Int = 0xFF8A6200.toInt()
    const val WARNING_SOFT: Int = 0xFFFBF0CC.toInt()
    const val INFO: Int = 0xFF1F5F9F.toInt()
    const val SCRIM: Int = 0x73141618.toInt()
  }

  /** Prioridades P1 a P4 (paleta única por tema). */
  object PriorityDark {
    const val P1: Int = 0xFFFF5C63.toInt()
    const val P2: Int = 0xFFFFA83D.toInt()
    const val P3: Int = 0xFF5AA9F0.toInt()
    const val P4: Int = 0xFF8B9198.toInt()
  }

  object PriorityLight {
    const val P1: Int = 0xFFD1383F.toInt()
    const val P2: Int = 0xFFB86A00.toInt()
    const val P3: Int = 0xFF1F6FBF.toInt()
    const val P4: Int = 0xFF7A7E83.toInt()
  }

  /** Raios em dp. */
  object Radius {
    const val XS: Int = 8
    const val SM: Int = 12
    const val MD: Int = 16
    const val LG: Int = 24
    const val FULL: Int = 999
  }

  /** Espaçamentos em dp. */
  object Space {
    const val S1: Int = 4
    const val S2: Int = 8
    const val S3: Int = 12
    const val S4: Int = 16
    const val S5: Int = 20
    const val S6: Int = 24
    const val S8: Int = 32
    const val S10: Int = 40
    const val S16: Int = 64
  }

  /** Durações de animação em ms. */
  object Duration {
    const val FAST: Int = 120
    const val BASE: Int = 220
    const val SLOW: Int = 320
    const val EMPHASIZED: Int = 420
  }
}
