// Desfazer conclusão POR TAREFA. Cada tarefa concluída entra numa lista com a janela
// livre de 5 min (UNDO_WINDOW_MS, a mesma do rules-engine). A faixa mostra a última
// que ainda está na vista; ao desfazer ou fechar, a anterior reaparece, então concluir
// a segunda tarefa não faz perder o "Desfazer" da primeira. Quem registra é o caso de
// uso `completeTask`, então TODO ponto de conclusão (linha, detalhe, passos, resolver)
// passa por aqui sem a tela precisar lembrar.
import { UNDO_WINDOW_MS } from '@/core/rules-engine';

/** Quanto tempo a faixa de uma conclusão fica na tela (a janela de desfazer segue por 5 min). */
export const TOAST_VISIBLE_MS = 8_000;
/** Quanto a mensagem "Reaberta" fica na tela. */
export const REOPENED_MS = 6_000;

export interface UndoEntry {
  id: string;
  title: string;
  /** Fim da janela livre de desfazer. */
  until: number;
  /** Até quando a faixa mostra esta entrada. */
  shownUntil: number;
}

export interface ReopenedNotice {
  title: string;
  debt: boolean;
  until: number;
}

export interface UndoState {
  entries: readonly UndoEntry[];
  reopened: ReopenedNotice | null;
}

export const EMPTY_UNDO_STATE: UndoState = { entries: [], reopened: null };

/** Entra uma conclusão (a mesma tarefa de novo substitui a anterior) e tira o que já expirou. */
export function addEntry(
  state: UndoState,
  task: { id: string; title: string },
  doneAt: number,
  now: number,
): UndoState {
  const kept = state.entries.filter((e) => e.id !== task.id && e.until > now);
  const entry: UndoEntry = {
    id: task.id,
    title: task.title,
    until: doneAt + UNDO_WINDOW_MS,
    shownUntil: now + TOAST_VISIBLE_MS,
  };
  return { entries: [...kept, entry], reopened: null };
}

/** Tira a tarefa da lista (desfeita, reaberta por outra tela ou dispensada). */
export function removeEntry(state: UndoState, id: string): UndoState {
  if (!state.entries.some((e) => e.id === id)) return state;
  return { ...state, entries: state.entries.filter((e) => e.id !== id) };
}

/** A entrada que a faixa mostra agora: a mais recente ainda na vista e dentro da janela. */
export function visibleEntry(state: UndoState, now: number): UndoEntry | null {
  for (let i = state.entries.length - 1; i >= 0; i--) {
    const e = state.entries[i];
    if (e && e.shownUntil > now && e.until > now) return e;
  }
  return null;
}

/** Quantas outras conclusões também estão na vista (pro "+N"). */
export function otherVisibleCount(state: UndoState, now: number): number {
  const shown = visibleEntry(state, now);
  if (!shown) return 0;
  return state.entries.filter((e) => e !== shown && e.shownUntil > now && e.until > now).length;
}

/** Aviso de reaberta: só enquanto não expirou. */
export function visibleReopened(state: UndoState, now: number): ReopenedNotice | null {
  return state.reopened && state.reopened.until > now ? state.reopened : null;
}

/** A tarefa ainda tem desfazer livre guardado? */
export function canUndo(state: UndoState, id: string, now: number): boolean {
  return state.entries.some((e) => e.id === id && e.until > now);
}

/** Próximo instante em que a faixa muda sozinha (pra agendar a re-renderização). */
export function nextExpiry(state: UndoState, now: number): number | null {
  const times: number[] = [];
  for (const e of state.entries) {
    if (e.shownUntil > now) times.push(e.shownUntil);
    if (e.until > now) times.push(e.until);
  }
  if (state.reopened && state.reopened.until > now) times.push(state.reopened.until);
  return times.length > 0 ? Math.min(...times) : null;
}

/** Mensagem da faixa; separada pra testar sem React. */
export function toastMessage(kind: 'done' | 'reopened', debt = false): string {
  if (kind === 'done') return 'Concluída.';
  return debt
    ? 'Reaberta. A dívida voltou: os vídeos curtos travam de novo.'
    : 'Reaberta. A tarefa voltou pra lista.';
}

// ---------- Estado global (um só por app) ----------

let current: UndoState = EMPTY_UNDO_STATE;
const listeners = new Set<() => void>();

function set(next: UndoState) {
  if (next === current) return;
  current = next;
  listeners.forEach((l) => l());
}

export const undoStore = {
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  getState: (): UndoState => current,
  /** Chamado por `completeTask`. */
  recordCompleted(task: { id: string; title: string }, doneAt: number, now: number): void {
    set(addEntry(current, task, doneAt, now));
  },
  /** Chamado por `uncompleteTask` (de qualquer tela). */
  recordReopened(id: string): void {
    set(removeEntry(current, id));
  },
  /** Depois de desfazer pela faixa: mostra a mensagem de reaberta. */
  noteReopened(title: string, debt: boolean, now: number): void {
    set({ ...current, reopened: { title, debt, until: now + REOPENED_MS } });
  },
  /** Fecha o aviso de reaberta ou esconde a faixa da entrada (a janela de 5 min segue valendo). */
  dismiss(now: number): void {
    const shown = visibleEntry(current, now);
    if (current.reopened) {
      set({ ...current, reopened: null });
    } else if (shown) {
      set({
        ...current,
        entries: current.entries.map((e) => (e === shown ? { ...e, shownUntil: now } : e)),
      });
    }
  },
  /** Só pra testes. */
  reset(): void {
    set(EMPTY_UNDO_STATE);
  },
};
