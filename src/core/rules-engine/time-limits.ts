// Limite de tempo por dia (ADR 0017). Funções puras: normalizar, comparar,
// medir se afrouxa e expandir categoria em apps pro snapshot. O contador de uso
// fica no Kotlin (UsageStats); aqui só se descreve o limite.
import { CATEGORY_LABELS, isCategory, isCategoryExempt } from './categories';
import { isProtectedPackage, shortVideoTarget } from './rules';
import {
  ALL_APP_CATEGORIES,
  MAX_TIME_LIMIT_MS,
  MIN_TIME_LIMIT_MS,
  type AppCategory,
  type CategoryApp,
  type TimeLimitRule,
  type TimelineLimitApp,
  type TimelineTimeLimit,
} from './types';

/** Chave estável do limite: um por app e um por categoria. */
export function timeLimitKey(rule: TimeLimitRule): string {
  return 'category' in rule.target
    ? `cat:${rule.target.category}`
    : `app:${rule.target.packageName}`;
}

/** Nome pra mostrar ("Instagram", "Jogos"). */
export function timeLimitLabel(rule: TimeLimitRule): string {
  return 'category' in rule.target ? CATEGORY_LABELS[rule.target.category] : rule.target.label;
}

function byKey(a: TimeLimitRule, b: TimeLimitRule): number {
  const ka = timeLimitKey(a);
  const kb = timeLimitKey(b);
  return ka < kb ? -1 : ka > kb ? 1 : 0;
}

/**
 * Confere e põe os limites em ordem canônica (por chave), pra gravar e comparar
 * sempre igual. Devolve a mensagem de erro se algum for inválido.
 */
export function normalizeTimeLimits(
  limits: readonly TimeLimitRule[],
): { ok: true; value: TimeLimitRule[] } | { ok: false; error: string } {
  const seen = new Set<string>();
  const value: TimeLimitRule[] = [];
  for (const limit of limits) {
    const dailyMs = limit.dailyMs;
    if (
      !Number.isFinite(dailyMs) ||
      !Number.isInteger(dailyMs) ||
      dailyMs < MIN_TIME_LIMIT_MS ||
      dailyMs > MAX_TIME_LIMIT_MS
    ) {
      return { ok: false, error: 'O limite precisa ficar entre 1 minuto e 23h59 por dia.' };
    }
    let clean: TimeLimitRule;
    if ('category' in limit.target) {
      if (!isCategory(limit.target.category)) return { ok: false, error: 'Categoria inválida.' };
      clean = { target: { category: limit.target.category }, dailyMs };
    } else {
      const { packageName, label, scope } = limit.target;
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
      clean = { target: { packageName, label, scope }, dailyMs };
    }
    const key = timeLimitKey(clean);
    if (seen.has(key)) return { ok: false, error: `${timeLimitLabel(clean)} aparece duas vezes.` };
    seen.add(key);
    value.push(clean);
  }
  return { ok: true, value: value.sort(byKey) };
}

function scopeOf(rule: TimeLimitRule): 'app' | 'short_video' {
  return 'category' in rule.target ? 'app' : rule.target.scope;
}

/** Mesmos alvos, mesmo tempo e mesmo efeito? (O nome não conta.) */
export function sameTimeLimits(a: readonly TimeLimitRule[], b: readonly TimeLimitRule[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((ra) =>
    b.some(
      (rb) =>
        timeLimitKey(rb) === timeLimitKey(ra) &&
        rb.dailyMs === ra.dailyMs &&
        scopeOf(rb) === scopeOf(ra),
    ),
  );
}

/**
 * `next` afrouxa algum limite de `current`? Afrouxar é tirar um limite, aumentar o
 * tempo ou trocar "app inteiro" por "só vídeo curto". Pôr limite novo, diminuir o
 * tempo ou trocar "só vídeo curto" por "app inteiro" endurece.
 */
export function loosensTimeLimits(
  current: readonly TimeLimitRule[],
  next: readonly TimeLimitRule[],
): boolean {
  return current.some((rc) => {
    const rn = next.find((r) => timeLimitKey(r) === timeLimitKey(rc));
    return (
      rn === undefined ||
      rn.dailyMs > rc.dailyMs ||
      (scopeOf(rc) === 'app' && scopeOf(rn) === 'short_video')
    );
  });
}

/** Lista nova depois de pôr, trocar ou tirar o limite de um alvo (`dailyMs` null tira). */
export function withTimeLimit(
  current: readonly TimeLimitRule[],
  limit: TimeLimitRule,
  dailyMs: number | null,
): TimeLimitRule[] {
  const key = timeLimitKey(limit);
  const rest = current.filter((r) => timeLimitKey(r) !== key);
  const next = dailyMs === null ? rest : [...rest, { ...limit, dailyMs }];
  const normalized = normalizeTimeLimits(next);
  return normalized.ok ? normalized.value : [...current];
}

/**
 * Limites do contrato no formato do snapshot. Limite de categoria vira a lista de
 * apps instalados dela, sem isentos (Instagram e YouTube só perdem o vídeo curto, como
 * no bloqueio por categoria). Categoria sem nenhum app instalado some. Em ordem de chave.
 */
export function compileTimeLimits(
  limits: readonly TimeLimitRule[],
  apps: readonly CategoryApp[],
): TimelineTimeLimit[] {
  const out: TimelineTimeLimit[] = [];
  for (const limit of [...limits].sort(byKey)) {
    const base = { id: timeLimitKey(limit), label: timeLimitLabel(limit), dailyMs: limit.dailyMs };
    if ('category' in limit.target) {
      const category: AppCategory = limit.target.category;
      const members: TimelineLimitApp[] = apps
        .filter(
          (a) => a.category === category && a.exempt !== true && !isCategoryExempt(a.packageName),
        )
        .map((a) => ({ packageName: a.packageName, ...contentOf(a.packageName) }))
        .sort((a, b) =>
          a.packageName < b.packageName ? -1 : a.packageName > b.packageName ? 1 : 0,
        );
      if (members.length > 0) out.push({ ...base, apps: members });
    } else {
      const { packageName, scope } = limit.target;
      out.push({
        ...base,
        apps: [{ packageName, ...(scope === 'short_video' ? contentOf(packageName) : {}) }],
      });
    }
  }
  return out;
}

function contentOf(packageName: string): { content?: TimelineLimitApp['content'] } {
  const target = shortVideoTarget(packageName);
  return target === null ? {} : { content: target };
}

/** Categorias com limite, na ordem da tela. */
export function limitedCategories(limits: readonly TimeLimitRule[]): AppCategory[] {
  return ALL_APP_CATEGORIES.filter((c) =>
    limits.some((l) => 'category' in l.target && l.target.category === c),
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
