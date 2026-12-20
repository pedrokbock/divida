import { parseQuickAdd } from '@/features/tasks/quick-add-parser';

import {
  buildQuickInput,
  EMPTY_CHIPS,
  highlightSegments,
  isoDayFrom,
  resolveQuick,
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
