// Limite de tempo por dia (ADR 0017 e 0019). Funções puras: normalizar, comparar,
// medir se afrouxa e expandir categoria em apps pro snapshot. O contador de uso
// fica no Kotlin (UsageStats); aqui só se descreve o limite.
//
// Um limite tem vários alvos (apps e categorias) e um tempo só, somado entre eles.
// O formato antigo (um alvo por limite, ADR 0017) continua sendo lido: vira um limite
// de um alvo só, com a mesma chave de antes.
import { CATEGORY_LABELS, isCategory, isCategoryExempt } from './categories';
import { isProtectedPackage, shortVideoTarget } from './rules';
import {
  ALL_APP_CATEGORIES,
  MAX_TIME_LIMIT_MS,
  MIN_TIME_LIMIT_MS,
  type AppCategory,
  type BlockScope,
  type CategoryApp,
  type ContentTarget,
  type LegacyTimeLimitRule,
  type TimeLimitRule,
  type TimeLimitTarget,
  type TimelineLimitApp,
  type TimelineTimeLimit,
} from './types';

/** Chave estável de um alvo: "app:<pacote>" ou "cat:<categoria>". */
export function targetKey(target: TimeLimitTarget): string {
  return 'category' in target ? `cat:${target.category}` : `app:${target.packageName}`;
}

/** Nome de um alvo pra mostrar ("Instagram", "Jogos"). */
export function targetLabel(target: TimeLimitTarget): string {
  return 'category' in target ? CATEGORY_LABELS[target.category] : target.label;
}

/** O que barrar ao estourar: categoria sempre barra o app (menos Reels/Shorts, ver compile). */
function targetScope(target: TimeLimitTarget): BlockScope {
  return 'category' in target ? 'app' : target.scope;
}

/** Chave estável do limite (o `id`). */
export function timeLimitKey(rule: Pick<TimeLimitRule, 'id'>): string {
  return rule.id;
}

/** Id de um limite novo a partir de um sufixo único (quem chama gera o sufixo). */
export function newTimeLimitId(unique: string): string {
  return `lim:${unique}`;
}

/** Limite do formato antigo ou do novo: devolve sempre o novo. */
export function upgradeTimeLimit(raw: TimeLimitRule | LegacyTimeLimitRule): TimeLimitRule {
  if ('targets' in raw) return raw;
  return { id: targetKey(raw.target), targets: [raw.target], dailyMs: raw.dailyMs };
}

/** Nome pra mostrar: o que a pessoa deu, ou os alvos ("Instagram, TikTok e mais 1"). */
export function timeLimitLabel(rule: TimeLimitRule): string {
  const name = rule.name?.trim();
  if (name) return name;
  const labels = rule.targets.map(targetLabel);
  if (labels.length <= 2) return labels.join(', ');
  return `${labels[0]}, ${labels[1]} e mais ${labels.length - 2}`;
}

function byId(a: TimeLimitRule, b: TimeLimitRule): number {
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

function cleanTarget(
  target: TimeLimitTarget,
): { ok: true; value: TimeLimitTarget } | { ok: false; error: string } {
  if ('category' in target) {
    if (!isCategory(target.category)) return { ok: false, error: 'Categoria inválida.' };
    return { ok: true, value: { category: target.category } };
  }
  const { packageName, label, scope } = target;
  if (packageName.trim() === '') return { ok: false, error: 'Limite sem app.' };
  if (isProtectedPackage(packageName)) {
    return { ok: false, error: `${label} não pode ter limite.` };
  }
  if (scope !== 'app' && scope !== 'short_video') {
    return { ok: false, error: `Limite inválido para ${label}.` };
  }
  if (scope === 'short_video' && shortVideoTarget(packageName) === null) {
    return { ok: false, error: `${label} só pode ser limitado inteiro.` };
  }
  return { ok: true, value: { packageName, label, scope } };
}

/**
 * Confere e põe os limites em ordem canônica (por id), pra gravar e comparar sempre
 * igual. Aceita o formato antigo (um alvo) e o novo. Devolve a mensagem de erro se
 * algum for inválido.
 */
export function normalizeTimeLimits(
  limits: readonly (TimeLimitRule | LegacyTimeLimitRule)[],
): { ok: true; value: TimeLimitRule[] } | { ok: false; error: string } {
  const seenIds = new Set<string>();
  const value: TimeLimitRule[] = [];
  for (const raw of limits) {
    const limit = upgradeTimeLimit(raw);
    const dailyMs = limit.dailyMs;
    if (
      !Number.isFinite(dailyMs) ||
      !Number.isInteger(dailyMs) ||
      dailyMs < MIN_TIME_LIMIT_MS ||
      dailyMs > MAX_TIME_LIMIT_MS
    ) {
      return { ok: false, error: 'O limite precisa ficar entre 1 minuto e 23h59 por dia.' };
    }
    if (limit.id.trim() === '') return { ok: false, error: 'Limite sem identificação.' };
    if (limit.targets.length === 0)
      return { ok: false, error: 'Escolha pelo menos um app ou categoria.' };
    const targets: TimeLimitTarget[] = [];
    const seenTargets = new Set<string>();
    for (const target of limit.targets) {
      const clean = cleanTarget(target);
      if (!clean.ok) return clean;
      const key = targetKey(clean.value);
      if (seenTargets.has(key)) {
        return {
          ok: false,
          error: `${targetLabel(clean.value)} aparece duas vezes no mesmo limite.`,
        };
      }
      seenTargets.add(key);
      targets.push(clean.value);
    }
    targets.sort((a, b) =>
      targetKey(a) < targetKey(b) ? -1 : targetKey(a) > targetKey(b) ? 1 : 0,
    );
    const name = limit.name?.trim();
    const clean: TimeLimitRule = {
      id: limit.id,
      ...(name ? { name: name.slice(0, 40) } : {}),
      targets,
      dailyMs,
    };
    if (seenIds.has(clean.id))
      return { ok: false, error: `${timeLimitLabel(clean)} aparece duas vezes.` };
    seenIds.add(clean.id);
    value.push(clean);
  }
  return { ok: true, value: value.sort(byId) };
}

/** Mesmos alvos e efeito de um conjunto de alvos? */
function sameTargets(a: readonly TimeLimitTarget[], b: readonly TimeLimitTarget[]): boolean {
  return (
    a.length === b.length &&
    a.every((ta) =>
      b.some((tb) => targetKey(tb) === targetKey(ta) && targetScope(tb) === targetScope(ta)),
    )
  );
}

/** Mesmo id, mesmo tempo e mesmos alvos com o mesmo efeito? (O nome não conta.) */
export function sameTimeLimits(a: readonly TimeLimitRule[], b: readonly TimeLimitRule[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((ra) =>
    b.some(
      (rb) => rb.id === ra.id && rb.dailyMs === ra.dailyMs && sameTargets(ra.targets, rb.targets),
    ),
  );
}

/**
 * `next` afrouxa algum limite de `current`? Afrouxar é tirar um limite, aumentar o
 * tempo, tirar um alvo dele ou trocar "app inteiro" por "só vídeo curto". Pôr limite
 * novo, diminuir o tempo, juntar mais um alvo ou trocar "só vídeo curto" por "app
 * inteiro" endurece.
 */
export function loosensTimeLimits(
  current: readonly TimeLimitRule[],
  next: readonly TimeLimitRule[],
): boolean {
  return current.some((rc) => {
    const rn = next.find((r) => r.id === rc.id);
    if (rn === undefined || rn.dailyMs > rc.dailyMs) return true;
    return rc.targets.some((tc) => {
      const tn = rn.targets.find((t) => targetKey(t) === targetKey(tc));
      return tn === undefined || (targetScope(tc) === 'app' && targetScope(tn) === 'short_video');
    });
  });
}

/**
 * Lista nova depois de pôr, trocar ou tirar um limite (pela chave dele). `dailyMs`
 * null tira o limite; senão grava `limit` com esse tempo. Resultado inválido não muda nada.
 */
export function withTimeLimit(
  current: readonly TimeLimitRule[],
  limit: TimeLimitRule,
  dailyMs: number | null,
): TimeLimitRule[] {
  const rest = current.filter((r) => r.id !== limit.id);
  const next = dailyMs === null ? rest : [...rest, { ...limit, dailyMs }];
  const normalized = normalizeTimeLimits(next);
  return normalized.ok ? normalized.value : [...current];
}

/**
 * Limites do contrato no formato do snapshot. Os alvos viram uma lista só de apps:
 * - categoria vira os apps instalados dela, sem isentos (WhatsApp, bancos, mapas...);
 *   Instagram e YouTube numa categoria perdem só o vídeo curto, como no bloqueio por categoria;
 * - app escolhido na mão entra como foi escolhido (app inteiro ou só o vídeo curto);
 * - app que aparece mais de uma vez no limite entra uma vez só, com o efeito mais forte.
 * Limite sem nenhum app instalado some. Em ordem de id.
 */
export function compileTimeLimits(
  limits: readonly TimeLimitRule[],
  apps: readonly CategoryApp[],
): TimelineTimeLimit[] {
  const out: TimelineTimeLimit[] = [];
  for (const limit of [...limits].sort(byId)) {
    // pacote -> "whole" (app inteiro) ou conteúdo (só vídeo curto)
    const members = new Map<string, ContentTarget | 'whole'>();
    const put = (packageName: string, effect: ContentTarget | 'whole') => {
      if (members.get(packageName) === 'whole') return;
      members.set(packageName, effect);
    };
    for (const target of limit.targets) {
      if ('category' in target) {
        for (const a of apps) {
          if (a.category !== target.category) continue;
          if (a.exempt === true || isCategoryExempt(a.packageName)) continue;
          put(a.packageName, shortVideoTarget(a.packageName) ?? 'whole');
        }
      } else {
        const content = shortVideoTarget(target.packageName);
        put(
          target.packageName,
          target.scope === 'short_video' && content !== null ? content : 'whole',
        );
      }
    }
    const list: TimelineLimitApp[] = [...members.entries()]
      .map(([packageName, effect]) => ({
        packageName,
        ...(effect === 'whole' ? {} : { content: effect }),
      }))
      .sort((a, b) => (a.packageName < b.packageName ? -1 : a.packageName > b.packageName ? 1 : 0));
    if (list.length > 0) {
      out.push({ id: limit.id, label: timeLimitLabel(limit), dailyMs: limit.dailyMs, apps: list });
    }
  }
  return out;
}

/** Categorias com limite, na ordem da tela. */
export function limitedCategories(limits: readonly TimeLimitRule[]): AppCategory[] {
  return ALL_APP_CATEGORIES.filter((c) =>
    limits.some((l) => l.targets.some((t) => 'category' in t && t.category === c)),
  );
}

/** "10 min", "1h30", "2h". */
export function formatLimit(ms: number): string {
  const minutes = Math.round(ms / 60_000);
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, '0')}`;
}

/** Tempo restante pra tela ("41 min", "1h05", "estourou"). */
export function formatRemaining(limitMs: number, usedMs: number): string {
  const left = limitMs - usedMs;
  if (left <= 0) return 'Limite atingido';
  const minutes = Math.ceil(left / 60_000);
  return `${formatLimit(minutes * 60_000)} restantes`;
}

/** Fração usada do limite, de 0 a 1. */
export function usedFraction(limitMs: number, usedMs: number): number {
  if (limitMs <= 0) return 1;
  return Math.min(1, Math.max(0, usedMs / limitMs));
}

/**
 * Pacotes que somam o uso de um limite, na tela (a mesma expansão do snapshot).
 * Serve pra calcular "usado hoje" no JS com o uso do dia de todos os apps.
 */
export function limitPackages(limit: TimeLimitRule, apps: readonly CategoryApp[]): string[] {
  return compileTimeLimits([limit], apps)[0]?.apps.map((a) => a.packageName) ?? [];
}
