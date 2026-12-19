// Variantes de build e o que cada uma liga. Puro (sem Expo), pra testar em Node.
// A variante vem do app.config.js (extra.variant), que lê DIVIDA_VARIANT na hora do build.
// Ver docs/variantes.md.

export type AppVariant = 'pessoal' | 'loja';

export const DEFAULT_VARIANT: AppVariant = 'pessoal';

const HOUR_MS = 60 * 60 * 1000;

export interface VariantFeatures {
  /** Serviço de Accessibility no APK (Reels e Shorts). */
  accessibility: boolean;
  /** Alvos de conteúdo (Reels, Shorts) aparecem no contrato. Dependem do Accessibility. */
  contentTargets: boolean;
  /**
   * Espera entre pedir e poder executar "Apagar todos os meus dados".
   * 0 = na hora. Na pessoal é a mesma espera de 24h do afrouxar do contrato,
   * pra apagar não virar o escape do pior dia.
   */
  dataWipeDelayMs: number;
}

export const VARIANT_FEATURES: Record<AppVariant, VariantFeatures> = {
  pessoal: { accessibility: true, contentTargets: true, dataWipeDelayMs: 24 * HOUR_MS },
  loja: { accessibility: false, contentTargets: false, dataWipeDelayMs: 0 },
};

/** Valor de extra.variant para a variante. Ausente ou desconhecido vira o padrão. */
export function parseVariant(raw: unknown): AppVariant {
  return raw === 'pessoal' || raw === 'loja' ? raw : DEFAULT_VARIANT;
}
