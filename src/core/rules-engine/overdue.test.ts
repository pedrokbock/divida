import { isOverdue } from './overdue';

const due = Date.UTC(2026, 11, 16, 23, 59);

describe('isOverdue', () => {
  it('não está atrasada antes do prazo', () => {
    expect(isOverdue({ status: 'open', dueAt: due }, due - 1)).toBe(false);
  });

  it('não está atrasada exatamente no prazo', () => {
    expect(isOverdue({ status: 'open', dueAt: due }, due)).toBe(false);
  });

  it('está atrasada depois do prazo', () => {
    expect(isOverdue({ status: 'open', dueAt: due }, due + 1)).toBe(true);
  });

  it('concluída ou arquivada nunca está atrasada', () => {
    expect(isOverdue({ status: 'done', dueAt: due }, due + 1)).toBe(false);
    expect(isOverdue({ status: 'archived', dueAt: due }, due + 1)).toBe(false);
  });
});
