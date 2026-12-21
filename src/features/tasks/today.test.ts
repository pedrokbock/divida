import { plannedTimeLabel, todayEmpty, todayHeadline } from './today';

describe('todayHeadline', () => {
  it('conta tarefas e atrasadas', () => {
    expect(todayHeadline(2, 3)).toBe('5 tarefas · 2 atrasadas');
    expect(todayHeadline(1, 0)).toBe('1 tarefa · 1 atrasada');
    expect(todayHeadline(0, 4)).toBe('4 tarefas');
    expect(todayHeadline(0, 1)).toBe('1 tarefa');
  });
  it('sem nada, tudo em dia', () => {
    expect(todayHeadline(0, 0)).toBe('Tudo em dia');
  });
});

describe('todayEmpty', () => {
  it('aponta Em breve quando há tarefas em outros dias', () => {
    expect(todayEmpty(1).title).toBe('Nada pra hoje');
    expect(todayEmpty(2).message).toContain('2 tarefas esperam');
  });
  it('sem tarefa nenhuma, convida a criar', () => {
    expect(todayEmpty(0).title).toBe('Nenhuma tarefa aberta');
  });
});

describe('plannedTimeLabel', () => {
  it('soma as durações e some quando não há nenhuma', () => {
    expect(
      plannedTimeLabel([{ durationMin: 30 }, { durationMin: null }, { durationMin: 60 }]),
    ).toBe('Tempo planejado: 1h30');
    expect(plannedTimeLabel([{ durationMin: null }])).toBeNull();
    expect(plannedTimeLabel([])).toBeNull();
  });
});
