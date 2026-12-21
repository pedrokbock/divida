import type { DayUsage } from './summary';
import {
  barValueText,
  categoriesWithUsage,
  filterByCategory,
  iconUri,
  initialOf,
  lastSevenDays,
  lineSegments,
  linePoints,
  weekStats,
  weekdayLetter,
} from './usage-view';

const usage: DayUsage = {
  totalMs: 100,
  apps: [
    { package: 'a', label: 'A', ms: 60, percent: 60 },
    { package: 'b', label: 'B', ms: 30, percent: 30 },
    { package: 'c', label: 'C', ms: 10, percent: 10 },
  ],
};
const cat = (p: string) => (p === 'c' ? 'game' : 'social') as 'game' | 'social';

describe('filtro por categoria', () => {
  it('null devolve tudo', () => expect(filterByCategory(usage, null, cat)).toBe(usage));
  it('refaz total e porcentagem', () => {
    const r = filterByCategory(usage, 'social', cat);
    expect(r.totalMs).toBe(90);
    expect(r.apps.map((a) => a.percent)).toEqual([67, 33]);
  });
  it('categoria vazia zera', () => {
    expect(filterByCategory(usage, 'video', cat)).toEqual({ totalMs: 0, apps: [] });
  });
  it('lista categorias por uso', () => {
    expect(categoriesWithUsage(usage, cat)).toEqual(['social', 'game']);
  });
});

describe('ícone', () => {
  it('monta o data uri ou null', () => {
    expect(iconUri('abc')).toBe('data:image/png;base64,abc');
    expect(iconUri(null)).toBeNull();
    expect(iconUri(' ')).toBeNull();
  });
  it('inicial', () => {
    expect(initialOf('instagram')).toBe('I');
    expect(initialOf('  ')).toBe('?');
  });
});

describe('gráfico', () => {
  it('texto do valor', () => {
    expect(barValueText({ label: '14', ms: 12 * 60_000, ratio: 1 }, true)).toBe('14 h: 12 min');
    expect(barValueText({ label: 'Insta', ms: 0, ratio: 0 }, false)).toBe('Insta: 0 min');
  });
  it('pontos no centro da coluna, y invertido', () => {
    const p = linePoints([0, 1], 100, 50);
    expect(p).toEqual([
      { x: 25, y: 50 },
      { x: 75, y: 0 },
    ]);
  });
  it('sem área devolve vazio', () => expect(linePoints([1], 0, 10)).toEqual([]));
  it('segmentos entre vizinhos', () => {
    const s = lineSegments([
      { x: 0, y: 0 },
      { x: 3, y: 4 },
    ]);
    expect(s).toHaveLength(1);
    expect(s[0].length).toBe(5);
    expect(s[0].cx).toBe(1.5);
    expect(lineSegments([{ x: 0, y: 0 }])).toEqual([]);
  });
});

describe('semana', () => {
  const OFFSET = -180;
  const NOW = Date.UTC(2026, 11, 20, 15, 0, 0); // dom., 20 dez 2026, 12h local
  it('7 dias, do mais antigo pro de hoje', () => {
    const days = lastSevenDays(NOW, OFFSET);
    expect(days).toHaveLength(7);
    expect(days[6].key).toBe('2026-12-20');
    expect(days[0].key).toBe('2026-12-14');
    expect(weekdayLetter(days[6], OFFSET)).toBe('D');
    expect(weekdayLetter(days[0], OFFSET)).toBe('S');
  });
  it('estatísticas', () => {
    expect(weekStats([0, 60_000, 180_000, 0, 0, 0, 0])).toEqual({
      totalMs: 240_000,
      averageMs: 34_286,
      peakIndex: 2,
    });
    expect(weekStats([0, 0]).peakIndex).toBe(-1);
    expect(weekStats([NaN, -5]).totalMs).toBe(0);
  });
});
