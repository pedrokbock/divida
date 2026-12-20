// Quais permissões cada recurso do app exige, e contas puras sobre isso. Sem
// React nem módulo nativo: quem chama passa o que falta no aparelho.
//
// Regra do produto (PROJETO.md 3.10): pedir cada permissão só quando precisa.
// Nenhum recurso exige tudo; o assistente abre só com o que o recurso ligado usa.
import type { PermissionKind } from 'focus-guard';

/** Recursos que dependem de permissão do Android. */
export type Feature =
  /** Bloquear apps inteiros (lista da dívida ou do controle de uso). */
  | 'blockApps'
  /** Bloquear só Reels/Shorts/TikTok/Kwai (serviço de Accessibility). */
  | 'blockShortVideo'
  /** Aba Uso: tempo de tela por app. */
  | 'usageStats'
  /** Avisos de tarefa perto de vencer. */
  | 'reminders';

/** Ordem em que o assistente pede quando mais de uma falta. */
export const PERMISSION_ORDER: PermissionKind[] = [
  'usageAccess',
  'overlay',
  'batteryOptimization',
  'notifications',
  'accessibility',
];

/** O que o recurso não funciona sem. */
export const ESSENTIAL: Record<Feature, PermissionKind[]> = {
  blockApps: ['usageAccess', 'overlay'],
  blockShortVideo: ['usageAccess', 'overlay', 'accessibility'],
  usageStats: ['usageAccess'],
  reminders: ['notifications'],
};

/** Ajuda o recurso a durar, mas ele funciona sem (não entra no pedido automático). */
export const RECOMMENDED: Record<Feature, PermissionKind[]> = {
  blockApps: ['notifications', 'batteryOptimization'],
  blockShortVideo: ['notifications', 'batteryOptimization'],
  usageStats: [],
  reminders: [],
};

export const FEATURE_LABEL: Record<Feature, string> = {
  blockApps: 'o bloqueio de apps',
  blockShortVideo: 'o bloqueio de Reels e Shorts',
  usageStats: 'a aba Uso',
  reminders: 'os lembretes',
};

function sortByOrder(kinds: Iterable<PermissionKind>): PermissionKind[] {
  const set = new Set(kinds);
  return PERMISSION_ORDER.filter((k) => set.has(k));
}

/** Permissões essenciais de um conjunto de recursos, sem repetir, na ordem do assistente. */
export function essentialFor(features: readonly Feature[]): PermissionKind[] {
  return sortByOrder(features.flatMap((f) => ESSENTIAL[f]));
}

/** Das essenciais dos recursos, as que ainda faltam no aparelho. */
export function missingFor(
  features: readonly Feature[],
  missing: readonly PermissionKind[],
): PermissionKind[] {
  return essentialFor(features).filter((k) => missing.includes(k));
}

/** Recursos ligados pelas regras de bloqueio: um escopo 'short_video' liga o de Reels. */
export function featuresFromScopes(scopes: readonly string[]): Feature[] {
  if (scopes.length === 0) return [];
  return scopes.includes('short_video') ? ['blockApps', 'blockShortVideo'] : ['blockApps'];
}

/** Permissões que passaram de faltando a concedidas entre duas leituras. */
export function newlyGranted(
  before: readonly PermissionKind[],
  after: readonly PermissionKind[],
): PermissionKind[] {
  return before.filter((k) => !after.includes(k));
}

/**
 * Pedido de uma tela de Bloqueio: tira o que já está concedido e o que este
 * build nem tem (ex.: acessibilidade na variante loja).
 */
export function toRequest(
  wanted: readonly PermissionKind[],
  missing: readonly PermissionKind[],
  available: readonly PermissionKind[],
): PermissionKind[] {
  return sortByOrder(wanted.filter((k) => available.includes(k) && missing.includes(k)));
}

/** Lê o parâmetro `kinds` da rota (`usageAccess,overlay`), ignorando nomes inválidos. */
export function parseKindsParam(raw: string | string[] | undefined): PermissionKind[] {
  const text = Array.isArray(raw) ? raw.join(',') : (raw ?? '');
  return sortByOrder(
    text
      .split(',')
      .map((s) => s.trim())
      .filter((s): s is PermissionKind => (PERMISSION_ORDER as string[]).includes(s)),
  );
}

/** Lê o parâmetro `feature` da rota; nome desconhecido vira null. */
export function parseFeatureParam(raw: string | string[] | undefined): Feature | null {
  const text = Array.isArray(raw) ? raw[0] : raw;
  return text && Object.hasOwn(ESSENTIAL, text) ? (text as Feature) : null;
}

/** Texto do contexto no topo do guia: por que a permissão está sendo pedida agora. */
export function requestContext(feature: Feature | null): string | null {
  return feature ? `Pra ligar ${FEATURE_LABEL[feature]}, o Dívida precisa de:` : null;
}
