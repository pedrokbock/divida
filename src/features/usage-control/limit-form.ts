// Lógica pura da folha "Adicionar limite": seleção de vários apps e categorias,
// "Selecionar tudo", tempo em horas e minutos, e montagem do limite. Sem React.
import {
  MAX_TIME_LIMIT_MS,
  MIN_TIME_LIMIT_MS,
  isCategoryExempt,
  isProtectedPackage,
  newTimeLimitId,
  shortVideoTarget,
  targetKey,
  type BlockScope,
  type TimeLimitRule,
  type TimeLimitTarget,
} from '@/core/rules-engine';

/** Um app da gaveta, só com o que a folha usa. */
export interface PickableApp {
  package: string;
  label: string;
}

/** Seleção por chave de alvo ("app:<pacote>", "cat:<categoria>"), na ordem em que foi marcada. */
export type Selection = ReadonlyMap<string, TimeLimitTarget>;

export function emptySelection(): Selection {
  return new Map();
}

/** Marca ou desmarca um alvo. */
export function toggleTarget(selection: Selection, target: TimeLimitTarget): Selection {
  const next = new Map(selection);
  const key = targetKey(target);
  if (next.has(key)) next.delete(key);
  else next.set(key, target);
  return next;
}

/** Alvo de app com o efeito padrão: só o vídeo curto quando o app tem (e o build deixa). */
export function appTarget(
  app: PickableApp,
  contentTargets: boolean,
  scope?: BlockScope,
): TimeLimitTarget {
  const canShort = contentTargets && shortVideoTarget(app.package) !== null;
  return {
    packageName: app.package,
    label: app.label,
    scope: scope ?? (canShort ? 'short_video' : 'app'),
  };
}

/** Apps que a folha lista: sem os protegidos (o próprio app, launcher...), filtrados pela busca. */
export function pickableApps(apps: readonly PickableApp[], query: string): PickableApp[] {
  const q = query.trim().toLocaleLowerCase('pt-BR');
  return apps
    .filter(
      (a) =>
        !isProtectedPackage(a.package) &&
        (q === '' || a.label.toLocaleLowerCase('pt-BR').includes(q)),
    )
    .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));
}

/**
 * "Selecionar tudo" sobre o que está na lista: marca todos, sem os isentos (WhatsApp,
 * bancos, mapas: quem quiser um deles, toca nele). Se tudo já estava marcado, desmarca.
 */
export function toggleAllApps(
  selection: Selection,
  shown: readonly PickableApp[],
  contentTargets: boolean,
): Selection {
  const candidates = shown.filter((a) => !isCategoryExempt(a.package));
  const allOn = candidates.length > 0 && candidates.every((a) => selection.has(`app:${a.package}`));
  const next = new Map(selection);
  for (const app of candidates) {
    const key = `app:${app.package}`;
    if (allOn) next.delete(key);
    else if (!next.has(key)) next.set(key, appTarget(app, contentTargets));
  }
  return next;
}

/** Todos os alvos da lista estão marcados? (pro rótulo "Selecionar tudo" / "Limpar") */
export function allAppsSelected(selection: Selection, shown: readonly PickableApp[]): boolean {
  const candidates = shown.filter((a) => !isCategoryExempt(a.package));
  return candidates.length > 0 && candidates.every((a) => selection.has(`app:${a.package}`));
}

/** Seleção fora dos alvos que já têm limite próprio? Só avisa; não impede. */
export function selectionCount(selection: Selection): number {
  return selection.size;
}

// ---------- Tempo ----------

export interface HoursMinutes {
  hours: number;
  minutes: number;
}

export function msToHm(ms: number): HoursMinutes {
  const total = Math.round(ms / 60_000);
  return { hours: Math.floor(total / 60), minutes: total % 60 };
}

export function hmToMs(hm: HoursMinutes): number {
  return (hm.hours * 60 + hm.minutes) * 60_000;
}

/** Tempo dentro do que o engine aceita (1 min a 23h59). */
export function isValidDaily(hm: HoursMinutes): boolean {
  const ms = hmToMs(hm);
  return Number.isInteger(ms) && ms >= MIN_TIME_LIMIT_MS && ms <= MAX_TIME_LIMIT_MS;
}

/** "30 min", "1 h 30 min": o texto grande da folha. */
export function describeHm(hm: HoursMinutes): string {
  if (hm.hours === 0) return `${hm.minutes} min`;
  if (hm.minutes === 0) return `${hm.hours} h`;
  return `${hm.hours} h ${hm.minutes} min`;
}

// ---------- Montagem ----------

export interface BuildInput {
  /** Se está editando, o limite original (mantém id e nome). */
  editing: TimeLimitRule | null;
  selection: Selection;
  hm: HoursMinutes;
  name: string;
  /** Um número único pra o id de limite novo (quem chama gera). */
  uniqueId: string;
  /** Alvos de app que a pessoa trocou entre "só vídeo curto" e "app inteiro". */
  scopes?: Readonly<Record<string, BlockScope>>;
}

/** Monta o limite pronto pro contrato, ou diz por que ainda não dá. */
export function buildLimit(
  input: BuildInput,
): { ok: true; value: TimeLimitRule } | { ok: false; error: string } {
  if (input.selection.size === 0)
    return { ok: false, error: 'Escolha pelo menos um app ou categoria.' };
  if (!isValidDaily(input.hm)) {
    return { ok: false, error: 'O tempo precisa ficar entre 1 minuto e 23h59 por dia.' };
  }
  const targets: TimeLimitTarget[] = [...input.selection.values()].map((t) => {
    if ('category' in t) return t;
    const scope = input.scopes?.[targetKey(t)];
    return scope !== undefined ? { ...t, scope } : t;
  });
  const name = input.name.trim();
  return {
    ok: true,
    value: {
      id: input.editing?.id ?? newTimeLimitId(input.uniqueId),
      ...(name ? { name } : input.editing?.name ? { name: input.editing.name } : {}),
      targets,
      dailyMs: hmToMs(input.hm),
    },
  };
}

/** Seleção que corresponde a um limite que já existe (pra editar). */
export function selectionOf(rule: TimeLimitRule): Selection {
  return new Map(rule.targets.map((t) => [targetKey(t), t] as const));
}

// ---------- Permissões ----------

/**
 * Recurso que o limite precisa: só vídeo curto (Reels, Shorts) exige o serviço de
 * Accessibility; o resto, só bloquear apps. Categoria e app inteiro ficam em `blockApps`.
 */
export function featureForLimit(rule: TimeLimitRule): 'blockShortVideo' | 'blockApps' {
  return rule.targets.some((t) => 'packageName' in t && t.scope === 'short_video')
    ? 'blockShortVideo'
    : 'blockApps';
}
