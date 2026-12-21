// Lógica pura da organização: ordem manual, arrastar e seções recolhidas.
// Sem React nem banco. As funções com 'worklet' rodam também na thread de UI.

/**
 * `sortOrder` de tarefa nova é o instante da criação (~1,7e12). Ordem manual grava
 * a posição na lista (0, 1, 2...). Abaixo deste limite o valor é posição manual.
 */
export const MANUAL_ORDER_LIMIT = 1_000_000_000;

export interface Orderable {
  id: string;
  sortOrder?: number;
  createdAt: number;
}

/** A lista já foi reordenada à mão (alguma tarefa tem posição manual)? */
export function hasManualOrder(items: readonly Orderable[]): boolean {
  return items.some((t) => typeof t.sortOrder === 'number' && t.sortOrder < MANUAL_ORDER_LIMIT);
}

/**
 * Ordena pela ordem manual quando existe (posições manuais primeiro, depois as
 * novas pela ordem de criação). Sem ordem manual, usa `fallback` (prioridade e prazo).
 */
export function sortByManualOrder<T extends Orderable>(
  items: readonly T[],
  fallback: (a: T, b: T) => number,
): T[] {
  const copy = [...items];
  if (!hasManualOrder(copy)) return copy.sort(fallback);
  return copy.sort(
    (a, b) =>
      (a.sortOrder ?? Infinity) - (b.sortOrder ?? Infinity) ||
      a.createdAt - b.createdAt ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}

/** Move o item de `from` para `to`, sem mutar. Índice fora da lista devolve cópia igual. */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  const copy = [...list];
  if (from < 0 || from >= copy.length || to < 0 || to >= copy.length || from === to) return copy;
  const [item] = copy.splice(from, 1);
  copy.splice(to, 0, item as T);
  return copy;
}

/** Em que posição o item `from` cai depois de arrastado `dy` pixels (alturas por posição). */
export function dropIndex(heights: readonly number[], from: number, dy: number): number {
  'worklet';
  const n = heights.length;
  if (n === 0 || from < 0 || from >= n) return from;
  let start = 0;
  for (let i = 0; i < from; i++) start += heights[i] ?? 0;
  const center = start + (heights[from] ?? 0) / 2 + dy;
  let acc = 0;
  for (let i = 0; i < n; i++) {
    acc += heights[i] ?? 0;
    if (center < acc) return i;
  }
  return n - 1;
}

/** Deslocamento vertical do item `index` enquanto `from` é arrastado para `to`. */
export function shiftFor(
  heights: readonly number[],
  index: number,
  from: number,
  to: number,
): number {
  'worklet';
  const h = heights[from] ?? 0;
  if (from < to && index > from && index <= to) return -h;
  if (from > to && index >= to && index < from) return h;
  return 0;
}

// ---------- Seções recolhidas (guardadas como JSON em settings) ----------

export const COLLAPSED_KEY = 'collapsed_sections';

/** Chave da seção (ou do grupo "sem seção" do projeto) no conjunto de recolhidas. */
export const sectionKey = (sectionId: string | null, projectId: string): string =>
  sectionId === null ? `loose:${projectId}` : `section:${sectionId}`;

/** Lê o valor salvo; qualquer coisa estranha vira conjunto vazio (nunca quebra a tela). */
export function parseCollapsed(raw: string | null): Set<string> {
  if (!raw) return new Set();
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return new Set();
    return new Set(value.filter((v): v is string => typeof v === 'string'));
  } catch {
    return new Set();
  }
}

export const serializeCollapsed = (set: ReadonlySet<string>): string => JSON.stringify([...set]);

/** Liga ou desliga a chave, sem mutar. */
export function toggleKey(set: ReadonlySet<string>, key: string): Set<string> {
  const next = new Set(set);
  if (!next.delete(key)) next.add(key);
  return next;
}
