// O que entra no contrato quando ele nasce junto com o primeiro limite (ou pelo
// botão "Assinar" da dívida): a lista da dívida padrão, só com os apps que estão
// neste celular. Sem isso um contrato só de limites ficaria sem lista da dívida e
// nem dava pra tirar o último limite depois.
import { defaultRules, type AppRule } from '@/core/rules-engine';

/** Lista padrão da dívida, podada pelos apps instalados (leitura vazia mantém tudo). */
export function signingRules(
  contentTargets: boolean,
  installedPackages: readonly string[],
): AppRule[] {
  const rules = defaultRules(contentTargets);
  if (installedPackages.length === 0) return rules;
  const present = new Set(installedPackages);
  const pruned = rules.filter((r) => present.has(r.packageName));
  // Nenhum dos quatro instalado: melhor manter a lista padrão que um contrato sem dívida.
  return pruned.length > 0 ? pruned : rules;
}
