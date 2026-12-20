// Duas camadas (ADR 0015, PROJETO.md 3.2 e REDESENHO seção 4).
//
// CONTROLE: vale sempre, com ou sem tarefa. É o que fica sempre bloqueado (lista do
//   Controle de uso, regras "sempre" do contrato, categorias "sempre"). Os limites de
//   tempo por dia (ADR 0017) também são controle, mas viajam à parte (time-limits.ts):
//   só o Kotlin sabe quanto já foi usado hoje.
// DÍVIDA: por cima, só liga com tarefa vencida ou evento de foco. As regras "com
//   dívida" (contrato e categorias) entram, e os vídeos curtos zeram.
// Concluiu ou arquivou: a dívida some e volta a valer só o controle.
//
// O contrato segura as duas camadas (contract.ts). Não existe "Pausar tudo": nada
// aqui nem no contrato desliga o controle ou a dívida de uma vez.
import { expandCategoryRules } from './categories';
import { mergeUsageRules, ruleTargets, type RuleTargets } from './rules';
import type { AppRule, CategoryApp, Contract, UsageRule } from './types';

/** Camada de controle que não depende do contrato. */
export interface ControlLayer {
  /** Controle de uso (ADR 0011): sempre bloqueado, sem contrato. */
  usageRules: readonly UsageRule[];
}

export interface LayerInput {
  control: ControlLayer;
  /** Contrato que vale no instante, se houver. */
  contract: Contract | null;
  /** Apps instalados com a categoria efetiva, pra expandir as regras por categoria. */
  apps: readonly CategoryApp[];
}

/** Todas as regras por app que valem, já com as categorias expandidas e o mais rígido por app. */
export function allRules(input: LayerInput): AppRule[] {
  const contractRules = input.contract?.rules ?? [];
  const categoryRules = expandCategoryRules(input.contract?.categoryRules ?? [], input.apps);
  // Categoria e regra explícita do mesmo app: fica o mais rígido de cada campo.
  const fromContract = mergeUsageRules(contractRules, []);
  const combined = new Map<string, AppRule>(fromContract.map((r) => [r.packageName, r]));
  for (const rule of categoryRules) {
    const current = combined.get(rule.packageName);
    if (current === undefined) combined.set(rule.packageName, rule);
    else combined.set(rule.packageName, mergeStricter(current, rule));
  }
  return mergeUsageRules([...combined.values()], input.control.usageRules);
}

function mergeStricter(a: AppRule, b: AppRule): AppRule {
  return {
    ...a,
    scope: a.scope === 'app' || b.scope === 'app' ? 'app' : 'short_video',
    when: a.when === 'always' || b.when === 'always' ? 'always' : 'debt',
  };
}

/** Camada de controle: o que bloqueia mesmo sem dívida. */
export function controlRules(input: LayerInput): AppRule[] {
  return allRules(input).filter((r) => r.when === 'always');
}

/** Camada de dívida: o que só entra com dívida. */
export function debtRules(input: LayerInput): AppRule[] {
  return allRules(input).filter((r) => r.when === 'debt');
}

function union<T>(a: readonly T[], b: readonly T[]): T[] {
  return [...new Set([...a, ...b])];
}

/**
 * O que o Kotlin aplica: o controle sempre, mais a dívida quando ela está ligada.
 * Mesmo formato do snapshot de antes (ADR 0015 não muda o schema).
 */
export function layerTargets(input: LayerInput, debt: boolean): RuleTargets {
  const all = allRules(input);
  const control = ruleTargets(
    all.filter((r) => r.when === 'always'),
    false,
  );
  const onDebt = debt
    ? ruleTargets(
        all.filter((r) => r.when === 'debt'),
        true,
      )
    : { blockedPackages: [], blockedContent: [] };
  return {
    // O atrito olha o conjunto inteiro de regras, com ou sem dívida.
    watchedPackages: ruleTargets(all, false).watchedPackages,
    blockedPackages: union(control.blockedPackages, onDebt.blockedPackages).sort(),
    blockedContent: union(control.blockedContent, onDebt.blockedContent).sort(),
  };
}
