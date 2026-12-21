import { UNDO_WINDOW_MS } from '@/core/rules-engine';

import {
  addEntry,
  canUndo,
  EMPTY_UNDO_STATE,
  nextExpiry,
  otherVisibleCount,
  removeEntry,
  TOAST_VISIBLE_MS,
  undoStore,
  visibleEntry,
  visibleReopened,
} from './undo-store';

const T0 = 1_000_000;
const a = { id: 'a', title: 'Primeira' };
const b = { id: 'b', title: 'Segunda' };

describe('desfazer por tarefa', () => {
  it('concluir a segunda não perde o Desfazer da primeira', () => {
    let s = addEntry(EMPTY_UNDO_STATE, a, T0, T0);
    s = addEntry(s, b, T0 + 2_000, T0 + 2_000);
    expect(visibleEntry(s, T0 + 3_000)?.id).toBe('b');
    expect(otherVisibleCount(s, T0 + 3_000)).toBe(1);
    // desfez a segunda: a primeira volta à faixa
    s = removeEntry(s, 'b');
    expect(visibleEntry(s, T0 + 3_000)?.id).toBe('a');
    expect(canUndo(s, 'a', T0 + 3_000)).toBe(true);
  });

  it('a faixa some depois do tempo visível, mas a janela de 5 min segue valendo', () => {
    const s = addEntry(EMPTY_UNDO_STATE, a, T0, T0);
    expect(visibleEntry(s, T0 + TOAST_VISIBLE_MS + 1)).toBeNull();
    expect(canUndo(s, 'a', T0 + TOAST_VISIBLE_MS + 1)).toBe(true);
    expect(canUndo(s, 'a', T0 + UNDO_WINDOW_MS + 1)).toBe(false);
  });

  it('concluir de novo a mesma tarefa substitui a entrada e limpa as expiradas', () => {
    let s = addEntry(EMPTY_UNDO_STATE, a, T0, T0);
    s = addEntry(s, a, T0 + UNDO_WINDOW_MS + 5, T0 + UNDO_WINDOW_MS + 5);
    expect(s.entries).toHaveLength(1);
  });

  it('janela de 5 min é por tarefa (a doneAt de cada uma)', () => {
    const s = addEntry(EMPTY_UNDO_STATE, a, T0, T0 + 1_000);
    expect(s.entries[0]?.until).toBe(T0 + UNDO_WINDOW_MS);
  });

  it('nextExpiry devolve o próximo instante em que algo muda', () => {
    const s = addEntry(EMPTY_UNDO_STATE, a, T0, T0);
    expect(nextExpiry(s, T0)).toBe(T0 + TOAST_VISIBLE_MS);
    expect(nextExpiry(EMPTY_UNDO_STATE, T0)).toBeNull();
  });
});

describe('undoStore global', () => {
  beforeEach(() => undoStore.reset());

  it('registra, avisa quem escuta e remove ao reabrir por qualquer tela', () => {
    const listener = jest.fn();
    const off = undoStore.subscribe(listener);
    undoStore.recordCompleted(a, T0, T0);
    expect(undoStore.getState().entries).toHaveLength(1);
    undoStore.recordReopened('a');
    expect(undoStore.getState().entries).toHaveLength(0);
    expect(listener).toHaveBeenCalledTimes(2);
    off();
  });

  it('mostra o aviso de reaberta e o fecha', () => {
    undoStore.recordCompleted(a, T0, T0);
    undoStore.recordReopened('a');
    undoStore.noteReopened('Primeira', true, T0);
    expect(visibleReopened(undoStore.getState(), T0 + 1)?.debt).toBe(true);
    undoStore.dismiss(T0 + 1);
    expect(visibleReopened(undoStore.getState(), T0 + 1)).toBeNull();
  });

  it('dispensar a faixa esconde só a entrada visível', () => {
    undoStore.recordCompleted(a, T0, T0);
    undoStore.dismiss(T0 + 100);
    expect(visibleEntry(undoStore.getState(), T0 + 101)).toBeNull();
    expect(canUndo(undoStore.getState(), 'a', T0 + 101)).toBe(true);
  });
});
