import { parseQuickAdd } from '@/features/tasks/quick-add-parser';

import {
  buildQuickInput,
  buildRoutineDraft,
  EMPTY_CHIPS,
  highlightSegments,
  isoDayFrom,
  resolveQuick,
  splitPastedLines,
  type QuickCatalog,
} from './to-input';

const OFFSET = -180;
// 2026-12-21 (segunda) 10h00 em Brasília
const NOW = Date.UTC(2026, 11, 21, 13, 0);

const catalog: QuickCatalog = {
  projects: [
    { id: 'inbox', name: 'Entrada' },
    { id: 'p-saude', name: 'Saúde' },
  ],
  sections: [{ id: 's-treino', projectId: 'p-saude', name: 'Treino' }],
  labels: [{ id: 'l-rotina', name: 'rotina' }],
};

function run(text: string, chips = EMPTY_CHIPS) {
  const parsed = parseQuickAdd(text, NOW, OFFSET, {
    projects: catalog.projects.map((p) => p.name),
    sections: catalog.sections.map((s) => s.name),
    labels: catalog.labels.map((l) => l.name),
  });
  const resolved = resolveQuick(parsed, chips, catalog);
  return { parsed, resolved, input: buildQuickInput(resolved, NOW, OFFSET) };
}

describe('buildQuickInput', () => {
  it('texto simples vira fim do dia de hoje na Entrada', () => {
    const { input } = run('pagar a luz');
    expect(input).toEqual({ title: 'pagar a luz', kind: 'end_of_day' });
  });

  it('chip Sem data vira kind none', () => {
    const { input } = run('ideia solta', { ...EMPTY_CHIPS, date: { kind: 'none' } });
    expect(input).toEqual({ title: 'ideia solta', kind: 'none' });
  });

  it('o texto vence o chip de data e de prioridade', () => {
    const { input, resolved } = run('academia amanhã 18h p1', {
      ...EMPTY_CHIPS,
      date: { kind: 'none' },
      priority: 3,
    });
    expect(resolved.dateFromText).toBe(true);
    expect(input).toMatchObject({ title: 'academia', kind: 'timed', priority: 1 });
    expect((input as { dueAt: number }).dueAt).toBe(Date.UTC(2026, 11, 22, 21, 0));
  });

  it('só o dia no texto vira 23h59 daquele dia', () => {
    const { input, resolved } = run('mercado amanhã');
    expect(resolved.dateFromText).toBe(true);
    expect(isoDayFrom(NOW, OFFSET, 1)).toBe('2026-12-22');
    expect(input).toMatchObject({ kind: 'timed', dueAt: Date.UTC(2026, 11, 23, 2, 59) });
  });

  it('projeto, seção e etiqueta do texto viram ids', () => {
    const { input, resolved } = run('treino de perna #saude /treino @Rotina');
    expect(resolved.missingProject).toBeNull();
    expect(input).toMatchObject({
      title: 'treino de perna',
      projectId: 'p-saude',
      sectionId: 's-treino',
      labelIds: ['l-rotina'],
    });
  });

  it('projeto inexistente é ignorado e avisado; o chip vale', () => {
    const { input, resolved } = run('algo #Fantasma', { ...EMPTY_CHIPS, projectId: 'p-saude' });
    expect(resolved.missingProject).toBe('Fantasma');
    expect(input).toMatchObject({ projectId: 'p-saude' });
  });

  it('etiqueta inexistente aparece em missingLabels', () => {
    const { resolved, input } = run('algo @nova');
    expect(resolved.missingLabels).toEqual(['nova']);
    expect((input as { labelIds?: string[] }).labelIds).toBeUndefined();
  });

  it('seção de outro projeto é descartada', () => {
    const { input } = run('algo', { ...EMPTY_CHIPS, projectId: null, sectionId: 's-treino' });
    expect((input as { sectionId?: string | null }).sectionId).toBeUndefined();
  });

  it('prazo vira dueAt e a data do texto vira data planejada', () => {
    const { input } = run('relatório amanhã {sexta 20h}');
    expect(input).toMatchObject({ kind: 'timed' });
    const timed = input as { dueAt: number; plannedAt?: number };
    expect(timed.dueAt).toBe(Date.UTC(2026, 11, 25, 23, 0));
    expect(timed.plannedAt).toBe(Date.UTC(2026, 11, 23, 2, 59));
  });

  it('prazo sem data no texto não inventa data planejada', () => {
    const { input } = run('relatório {sexta 20h}');
    expect((input as { plannedAt?: number }).plannedAt).toBeUndefined();
  });
});

describe('highlightSegments', () => {
  it('separa texto comum e trechos reconhecidos', () => {
    const text = 'ligar #Saúde hoje';
    const { parsed } = run(text);
    const segs = highlightSegments(text, parsed.tokens);
    expect(segs.map((s) => s.text).join('')).toBe(text);
    expect(segs.find((s) => s.type === 'project')?.text).toBe('#Saúde');
  });
});

describe('splitPastedLines', () => {
  it('uma tarefa por linha, sem marcadores de lista', () => {
    expect(splitPastedLines('- comprar pão\n* pagar luz\n1. ligar pro João\n\n  ')).toEqual([
      'comprar pão',
      'pagar luz',
      'ligar pro João',
    ]);
  });

  it('aceita quebra do Windows e caixa de seleção', () => {
    expect(splitPastedLines('[ ] a\r\n[x] b')).toEqual(['a', 'b']);
  });

  it('uma linha só (mesmo com Enter no fim) não é colagem', () => {
    expect(splitPastedLines('pagar luz')).toEqual([]);
    expect(splitPastedLines('pagar luz\n')).toEqual([]);
  });

  it('o padrão de cada linha vale por linha', () => {
    const lines = splitPastedLines('academia amanhã 18h p1\nler #Saúde');
    expect(lines).toHaveLength(2);
    expect(run(lines[0]).input).toMatchObject({ title: 'academia', priority: 1, kind: 'timed' });
    expect(run(lines[1]).input).toMatchObject({ title: 'ler', projectId: 'p-saude' });
  });
});

describe('recorrência e extras', () => {
  it('"toda segunda 18h" vira rotina com horário, projeto e prioridade', () => {
    const { resolved } = run('academia toda segunda 18h #Saúde p2');
    expect(buildRoutineDraft(resolved)).toEqual({
      title: 'academia',
      kind: 'timed',
      time: { hour: 18, minute: 0 },
      days: [1],
      active: true,
      projectId: 'p-saude',
      sectionId: null,
      priority: 2,
    });
  });

  it('sem hora a rotina é de fim do dia; sem recorrência não há rotina', () => {
    expect(buildRoutineDraft(run('beber água todo dia').resolved)).toMatchObject({
      kind: 'end_of_day',
      time: null,
      days: [0, 1, 2, 3, 4, 5, 6],
    });
    expect(buildRoutineDraft(run('beber água').resolved)).toBeNull();
  });

  it('descrição e duração dos chips entram na tarefa', () => {
    const { input } = run('estudar', { ...EMPTY_CHIPS, description: 'cap. 3', durationMin: 45 });
    expect(input).toMatchObject({ title: 'estudar', description: 'cap. 3', durationMin: 45 });
  });

  it('frase "daqui a 3 dias" chega como data da tarefa', () => {
    const { input } = run('pagar boleto daqui a 3 dias');
    expect(input).toMatchObject({
      title: 'pagar boleto',
      kind: 'timed',
      dueAt: Date.UTC(2026, 11, 25, 2, 59), // 24/12 23h59 em Brasília
    });
  });
});
