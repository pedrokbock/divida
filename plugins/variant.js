// Variantes de build do Dívida. Lido pelo app.config.js (Node, CommonJS).
// O JS do app tem a cópia tipada em src/features/variant/config.ts.

/** pessoal: com Accessibility (Reels e Shorts). loja: sem Accessibility, pra Play. */
const VARIANTS = ['pessoal', 'loja'];
const DEFAULT_VARIANT = 'pessoal';

/**
 * Valor da variável de ambiente para a variante. Vazio vira o padrão (pessoal),
 * pra não quebrar `npm run android`. Valor desconhecido é erro: build errado
 * não pode sair calado.
 */
function resolveVariant(raw) {
  const value = (raw ?? '').trim().toLowerCase();
  if (value === '') return DEFAULT_VARIANT;
  if (!VARIANTS.includes(value)) {
    throw new Error(
      `DIVIDA_VARIANT inválida: "${raw}". Use ${VARIANTS.join(' ou ')} (padrão: ${DEFAULT_VARIANT}).`,
    );
  }
  return value;
}

module.exports = { VARIANTS, DEFAULT_VARIANT, resolveVariant };
