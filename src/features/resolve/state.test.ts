import {
  buildResolveView,
  paidMessage,
  parseAction,
  parseTaskId,
  reasonProgress,
  type ResolvableTask,
} from './state';

const NOW = 1_000_000_000;
const overdue: ResolvableTask = {
  title: 'Pagar boleto',
  status: 'open',
  phase: 'overdue',
  dueAt: NOW - 3_600_000,
};
const base = { action: null, now: NOW, justResolved: null, remainingOverdue: 0 } as const;

describe('parseAction', () => {
  it('aceita as duas ações e ignora o resto', () => {
    expect(parseAction('concluir')).toBe('concluir');
    expect(parseAction('ARQUIVAR')).toBe('arquivar');
    expect(parseAction(['arquivar', 'x'])).toBe('arquivar');
    expect(parseAction('apagar')).toBeNull();
    expect(parseAction(undefined)).toBeNull();
  });
});

describe('parseTaskId', () => {
  it('decodifica e tolera id malformado', () => {
    expect(parseTaskId('a%20b%2Fc')).toBe('a b/c');
    expect(parseTaskId('100%')).toBe('100%');
    expect(parseTaskId(undefined)).toBe('');
  });
});

describe('buildResolveView', () => {
  it('carregando e inexistente', () => {
    expect(buildResolveView({ ...base, task: undefined }).kind).toBe('loading');
    expect(buildResolveView({ ...base, task: null }).kind).toBe('missing');
  });

  it('já resolvida em outro lugar', () => {
    const v = buildResolveView({ ...base, task: { ...overdue, status: 'done', phase: 'done' } });
    expect(v).toMatchObject({ kind: 'already', outcome: 'done' });
    const a = buildResolveView({ ...base, task: { ...overdue, status: 'archived' } });
    expect(a).toMatchObject({ kind: 'already', outcome: 'archived' });
  });

  it('atrasada: mostra o tempo vencido e o caminho pedido', () => {
    const c = buildResolveView({ ...base, task: overdue, action: 'concluir' });
    expect(c).toMatchObject({ kind: 'resolve', mode: 'concluir', overdueMs: 3_600_000 });
    const a = buildResolveView({ ...base, task: overdue, action: 'arquivar' });
    expect(a).toMatchObject({ kind: 'resolve', mode: 'arquivar', canArchive: true });
  });

  it('sem ação: os dois caminhos', () => {
    expect(buildResolveView({ ...base, task: overdue })).toMatchObject({ mode: 'both' });
  });

  it('arquivar tarefa que não está atrasada cai em concluir', () => {
    const locked = { ...overdue, phase: 'locked', dueAt: NOW + 1000 };
    const v = buildResolveView({ ...base, task: locked, action: 'arquivar' });
    expect(v).toMatchObject({
      mode: 'concluir',
      canArchive: false,
      archiveUnavailable: true,
      overdueMs: null,
    });
  });

  it('depois de resolver, mostra o fim com o que resta', () => {
    const done = { ...overdue, status: 'done' as const, phase: 'done' };
    const v = buildResolveView({ ...base, task: done, justResolved: 'done', remainingOverdue: 2 });
    expect(v).toMatchObject({ kind: 'paid', remaining: 2 });
  });
});

describe('reasonProgress', () => {
  it('conta sem espaços nas pontas e por ponto de código', () => {
    expect(reasonProgress('   ').length).toBe(0);
    expect(reasonProgress('😀😀').length).toBe(2);
    expect(reasonProgress('a'.repeat(50)).enough).toBe(true);
    expect(reasonProgress('a'.repeat(49))).toMatchObject({ enough: false, missing: 1 });
  });
});

describe('paidMessage', () => {
  it('dívida paga quando não resta nada', () => {
    expect(paidMessage('done', 0)).toMatchObject({ title: 'Dívida paga', tone: 'success' });
  });
  it('ainda há atrasadas', () => {
    expect(paidMessage('archived', 1).title).toBe('Ainda há 1 tarefa atrasada');
    expect(paidMessage('done', 3).title).toBe('Ainda há 3 tarefas atrasadas');
  });
});
