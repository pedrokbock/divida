// Estado da aba Bloqueio em palavras: quantas regras, o que está travado agora e
// como cada limite está (restante, barra). Puro: recebe o que já foi lido.
import {
  CATEGORY_LABELS,
  KNOWN_APP_LABELS,
  limitPackages,
  timeLimitLabel,
  usedFraction,
  type AppRule,
  type CategoryApp,
  type CategoryRule,
  type TimeLimitRule,
  type UsageRule,
} from '@/core/rules-engine';

/** Uso de hoje por pacote, em ms. null = sem leitura (sem permissão, erro ou build antigo). */
export type UsageToday = ReadonlyMap<string, number> | null;

export interface LimitStatus {
  rule: TimeLimitRule;
  label: string;
  /** null = não dá pra medir agora (sem "Acesso ao uso"). */
  usedMs: number | null;
  leftMs: number | null;
  /** 0 a 1; 0 quando não dá pra medir. */
  fraction: number;
  exceeded: boolean;
  /** Pacotes que somam o uso (já sem os isentos da categoria). */
  packages: string[];
  /** Um afrouxamento agendado tira este limite: quando passa a valer. */
  turnsOffAt: number | null;
}

export function limitStatuses(input: {
  limits: readonly TimeLimitRule[];
  usage: UsageToday;
  apps: readonly CategoryApp[];
  /** Contrato agendado (afrouxamento), se houver. */
  scheduled: { effectiveAt: number; timeLimits?: readonly TimeLimitRule[] } | null;
}): LimitStatus[] {
  return input.limits.map((rule) => {
    const packages = limitPackages(rule, input.apps);
    const usedMs =
      input.usage === null
        ? null
        : packages.reduce((sum, p) => sum + (input.usage?.get(p) ?? 0), 0);
    const turnsOff =
      input.scheduled !== null && !(input.scheduled.timeLimits ?? []).some((l) => l.id === rule.id);
    return {
      rule,
      label: timeLimitLabel(rule),
      usedMs,
      leftMs: usedMs === null ? null : Math.max(0, rule.dailyMs - usedMs),
      fraction: usedMs === null ? 0 : usedFraction(rule.dailyMs, usedMs),
      exceeded: usedMs !== null && usedMs >= rule.dailyMs,
      packages,
      turnsOffAt: turnsOff && input.scheduled ? input.scheduled.effectiveAt : null,
    };
  });
}

export interface BlockStateInput {
  usageRules: readonly UsageRule[];
  /** Regras do contrato por app ("sempre" e "com dívida"). */
  contractRules: readonly AppRule[];
  categoryRules: readonly CategoryRule[];
  limits: readonly LimitStatus[];
  /** Recursos ligados entre os do catálogo (Reels, Shorts, TikTok, Kwai). */
  features: { on: number; total: number };
  /** Tarefas atrasadas agora (a dívida). */
  overdueCount: number;
  /** Quantas categorias existem pra escolher. */
  categoryTotal: number;
}

export interface BlockState {
  /** Tem algo bloqueando ou limitando? */
  active: boolean;
  title: string;
  subtitle: string;
  /** Regras ligadas e total possível ("3 de 12"). */
  on: number;
  total: number;
  /** Linha da dívida atual. */
  debtLine: string;
  /** O que está travado agora, em palavras curtas. */
  lockedNow: string[];
}

function labelOf(rule: { packageName: string; label: string }): string {
  return rule.label !== '' ? rule.label : (KNOWN_APP_LABELS[rule.packageName] ?? rule.packageName);
}

export function blockState(input: BlockStateInput): BlockState {
  const debt = input.overdueCount > 0;
  const contractAlways = input.contractRules.filter((r) => r.when === 'always');
  const contractDebt = input.contractRules.filter((r) => r.when === 'debt');
  const categoriesOn = input.categoryRules.length;
  const limitsOn = input.limits.length;

  const on = input.features.on + categoriesOn + limitsOn;
  const total = input.features.total + input.categoryTotal + limitsOn;

  const lockedNow: string[] = [];
  for (const r of input.usageRules) lockedNow.push(`${labelOf(r)} (sempre)`);
  for (const r of contractAlways) {
    if (!input.usageRules.some((u) => u.packageName === r.packageName)) {
      lockedNow.push(`${labelOf(r)} (sempre)`);
    }
  }
  for (const r of input.categoryRules.filter((c) => c.when === 'always')) {
    lockedNow.push(`${CATEGORY_LABELS[r.category]} (sempre)`);
  }
  if (debt) {
    for (const r of contractDebt) lockedNow.push(`${labelOf(r)} (dívida)`);
    for (const r of input.categoryRules.filter((c) => c.when === 'debt')) {
      lockedNow.push(`${CATEGORY_LABELS[r.category]} (dívida)`);
    }
  }
  for (const l of input.limits.filter((s) => s.exceeded))
    lockedNow.push(`${l.label} (limite de hoje)`);

  const anyRule =
    on > 0 || contractDebt.length > 0 || contractAlways.length > 0 || input.usageRules.length > 0;
  const debtLine = debt
    ? `Dívida: ${input.overdueCount} ${input.overdueCount === 1 ? 'tarefa atrasada' : 'tarefas atrasadas'}.`
    : 'Sem dívida: nenhuma tarefa atrasada.';

  return {
    active: anyRule,
    title: anyRule ? 'Bloqueio ativo' : 'Nenhum bloqueio ativo',
    subtitle: anyRule
      ? `${on} de ${total} ${total === 1 ? 'regra ativa' : 'regras ativas'}`
      : 'Ligue um recurso, uma categoria ou um limite de tempo.',
    on,
    total,
    debtLine,
    lockedNow,
  };
}
