// Regras por app do contrato (tela Controle de uso). Decisão de 18/12/2026:
// cada app escolhido tem um alcance (app inteiro ou só o vídeo curto) e um
// gatilho (sempre, com contrato; ou só com dívida). Funções puras.
import {
  ALL_APP_TARGETS,
  ALL_CONTENT_TARGETS,
  APP_TARGET_PACKAGES,
  CONTENT_TARGET_PACKAGES,
  type AppRule,
  type AppTarget,
  type BlockScope,
  type BlockWhen,
  type ContentTarget,
  type UsageRule,
} from './types';

/** Apps sugeridos de saída, com o nome que a tela mostra. */
export const KNOWN_APP_LABELS: Readonly<Record<string, string>> = {
  [APP_TARGET_PACKAGES.tiktok]: 'TikTok',
  [APP_TARGET_PACKAGES.kwai]: 'Kwai',
  [CONTENT_TARGET_PACKAGES.instagram_reels]: 'Instagram',
  [CONTENT_TARGET_PACKAGES.youtube_shorts]: 'YouTube',
};

/**
 * Apps que nunca entram no contrato: o próprio Dívida, os ajustes e o telefone.
 * Bloquear um deles prenderia o usuário (sem como mexer em permissão nem ligar).
 * O Kotlin também tira o próprio app e a tela inicial da lista de instalados.
 */
export const PROTECTED_PACKAGES: readonly string[] = [
  'dev.pedro.divida',
  'com.android.settings',
  'com.android.phone',
  'com.android.dialer',
  'com.google.android.dialer',
  'com.samsung.android.dialer',
  'com.samsung.android.incallui',
];

const SCOPE_RANK: Record<BlockScope, number> = { short_video: 1, app: 2 };
const WHEN_RANK: Record<BlockWhen, number> = { debt: 1, always: 2 };

/** Conteúdo de vídeo curto que o Accessibility barra nesse app, ou null. */
export function shortVideoTarget(packageName: string): ContentTarget | null {
  return ALL_CONTENT_TARGETS.find((t) => CONTENT_TARGET_PACKAGES[t] === packageName) ?? null;
}

export function isProtectedPackage(packageName: string): boolean {
  return PROTECTED_PACKAGES.includes(packageName);
}

/**
 * Confere e põe as regras na ordem canônica (por pacote), pra gravar e comparar
 * sempre igual. Devolve a mensagem de erro se alguma regra for inválida.
 */
export function normalizeRules(
  rules: readonly AppRule[],
): { ok: true; value: AppRule[] } | { ok: false; error: string } {
  const seen = new Set<string>();
  for (const rule of rules) {
    if (rule.packageName.trim() === '') return { ok: false, error: 'Regra sem app.' };
    if (isProtectedPackage(rule.packageName)) {
      return { ok: false, error: `${rule.label} não pode ser bloqueado.` };
    }
    if (seen.has(rule.packageName)) {
      return { ok: false, error: `${rule.label} aparece duas vezes.` };
    }
    seen.add(rule.packageName);
    if (!(rule.scope in SCOPE_RANK) || !(rule.when in WHEN_RANK)) {
      return { ok: false, error: `Regra inválida para ${rule.label}.` };
    }
    if (rule.scope === 'short_video' && shortVideoTarget(rule.packageName) === null) {
      return { ok: false, error: `${rule.label} só pode ser bloqueado inteiro.` };
    }
  }
  const value = [...rules]
    .map((r) => ({ packageName: r.packageName, label: r.label, scope: r.scope, when: r.when }))
    .sort((a, b) => (a.packageName < b.packageName ? -1 : a.packageName > b.packageName ? 1 : 0));
  return { ok: true, value };
}

/** Mesmos apps, com o mesmo alcance e o mesmo gatilho? (O nome não conta.) */
export function sameRules(a: readonly AppRule[], b: readonly AppRule[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((ra) =>
    b.some(
      (rb) => rb.packageName === ra.packageName && rb.scope === ra.scope && rb.when === ra.when,
    ),
  );
}

/**
 * `next` afrouxa alguma coisa de `current`? Afrouxar é tirar um app, trocar
 * "app inteiro" por "só vídeo curto" ou trocar "sempre" por "com dívida".
 */
export function loosensRules(current: readonly AppRule[], next: readonly AppRule[]): boolean {
  return current.some((rc) => {
    const rn = next.find((r) => r.packageName === rc.packageName);
    return (
      rn === undefined ||
      SCOPE_RANK[rn.scope] < SCOPE_RANK[rc.scope] ||
      WHEN_RANK[rn.when] < WHEN_RANK[rc.when]
    );
  });
}

/** O que o Kotlin aplica num instante, dadas as regras e se há dívida (ou foco) valendo. */
export interface RuleTargets {
  watchedPackages: string[];
  blockedPackages: string[];
  blockedContent: ContentTarget[];
}

export function ruleTargets(rules: readonly AppRule[], debt: boolean): RuleTargets {
  const active = rules.filter((r) => r.when === 'always' || debt);
  const blockedPackages = active
    .filter((r) => r.scope === 'app')
    .map((r) => r.packageName)
    .sort();
  const contentOn = new Set(
    active.filter((r) => r.scope === 'short_video').map((r) => shortVideoTarget(r.packageName)),
  );
  // Atrito (decisão de 17/12): só TikTok e Kwai, quando estão no contrato como app inteiro.
  const frictionPackages = ALL_APP_TARGETS.map((t) => APP_TARGET_PACKAGES[t]);
  const watchedPackages = rules
    .filter((r) => r.scope === 'app' && frictionPackages.includes(r.packageName))
    .map((r) => r.packageName)
    .sort();
  return {
    watchedPackages,
    blockedPackages,
    blockedContent: ALL_CONTENT_TARGETS.filter((t) => contentOn.has(t)),
  };
}

/** Alguma regra de app inteiro (serviço de bloqueio) ou de vídeo curto (Accessibility)? */
export function hasRuleScope(rules: readonly AppRule[], scope: BlockScope): boolean {
  return rules.some((r) => r.scope === scope);
}

/**
 * Converte o contrato do formato antigo (alvos fixos) em regras. Tudo "com
 * dívida", que era a única regra antes de 18/12/2026.
 */
export function legacyRules(
  apps: readonly AppTarget[],
  content: readonly ContentTarget[],
): AppRule[] {
  const rules: AppRule[] = [
    ...ALL_APP_TARGETS.filter((t) => apps.includes(t)).map((t) => ({
      packageName: APP_TARGET_PACKAGES[t],
      scope: 'app' as const,
    })),
    ...ALL_CONTENT_TARGETS.filter((t) => content.includes(t)).map((t) => ({
      packageName: CONTENT_TARGET_PACKAGES[t],
      scope: 'short_video' as const,
    })),
  ].map((r) => ({ ...r, label: KNOWN_APP_LABELS[r.packageName] ?? r.packageName, when: 'debt' }));
  const normalized = normalizeRules(rules);
  return normalized.ok ? normalized.value : [];
}

/** Regras de saída antes do primeiro contrato: o comportamento de antes, tudo com dívida. */
export function defaultRules(withShortVideo: boolean): AppRule[] {
  return legacyRules(ALL_APP_TARGETS, withShortVideo ? ALL_CONTENT_TARGETS : []);
}

// ---------- Controle de uso (ADR 0011) ----------

/**
 * Confere e ordena as regras do Controle de uso, com as mesmas restrições das
 * regras do contrato (app protegido, app repetido, vídeo curto só no Instagram e
 * no YouTube).
 */
export function normalizeUsageRules(
  rules: readonly UsageRule[],
): { ok: true; value: UsageRule[] } | { ok: false; error: string } {
  const checked = normalizeRules(rules.map((r) => ({ ...r, when: 'always' as const })));
  if (!checked.ok) return checked;
  return {
    ok: true,
    value: checked.value.map((r) => ({
      packageName: r.packageName,
      label: r.label,
      scope: r.scope,
    })),
  };
}

/**
 * `next` afrouxa o Controle de uso? Afrouxar é tirar um app ou trocar "app
 * inteiro" por "só vídeo curto". Afrouxar passa pela espera de 10 s na tela.
 */
export function loosensUsageRules(
  current: readonly UsageRule[],
  next: readonly UsageRule[],
): boolean {
  return loosensRules(
    current.map((r) => ({ ...r, when: 'always' as const })),
    next.map((r) => ({ ...r, when: 'always' as const })),
  );
}

/**
 * Junta as regras do contrato com as do Controle de uso (que valem como "sempre").
 * Se o mesmo app está nas duas, fica o mais rígido de cada campo.
 */
export function mergeUsageRules(
  contractRules: readonly AppRule[],
  usageRules: readonly UsageRule[],
): AppRule[] {
  const byPackage = new Map<string, AppRule>();
  for (const r of contractRules) byPackage.set(r.packageName, { ...r });
  for (const u of usageRules) {
    const current = byPackage.get(u.packageName);
    if (current === undefined) {
      byPackage.set(u.packageName, { ...u, when: 'always' });
      continue;
    }
    byPackage.set(u.packageName, {
      ...current,
      scope: SCOPE_RANK[u.scope] > SCOPE_RANK[current.scope] ? u.scope : current.scope,
      when: 'always',
    });
  }
  return [...byPackage.values()].sort((a, b) =>
    a.packageName < b.packageName ? -1 : a.packageName > b.packageName ? 1 : 0,
  );
}
