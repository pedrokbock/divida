import {
  DAY_MS,
  dayKey,
  localDays,
  resolvePeriod,
  startOfLocalDay,
  startOfWeek,
  weekRange,
} from './period';

const BRT = -180;
const MIN = 60_000;
/** Horário local de Brasília como instante. Mês de 1 a 12. */
const brt = (y: number, mo: number, d: number, h = 0, mi = 0, s = 0, ms = 0) =>
  Date.UTC(y, mo - 1, d, h, mi, s, ms) + 180 * MIN;
/** Horário local num fuso qualquer. */
const at = (offset: number, y: number, mo: number, d: number, h = 0, mi = 0) =>
  Date.UTC(y, mo - 1, d, h, mi) - offset * MIN;

describe('dayKey e startOfLocalDay', () => {
  it('usa o dia local, não o UTC', () => {
    // 22h de Brasília já é o dia seguinte em UTC.
    expect(dayKey(brt(2026, 12, 17, 22), BRT)).toBe('2026-12-17');
    expect(dayKey(brt(2026, 12, 17, 0, 0), BRT)).toBe('2026-12-17');
    expect(dayKey(brt(2026, 12, 16, 23, 59, 59, 999), BRT)).toBe('2026-12-16');
  });

  it('meia-noite local e deslocamento de dias, virando mês e ano', () => {
    expect(startOfLocalDay(brt(2026, 12, 17, 15), BRT)).toBe(brt(2026, 12, 17));
    expect(startOfLocalDay(brt(2026, 12, 31, 23), BRT, 1)).toBe(brt(2027, 1, 1));
    expect(startOfLocalDay(brt(2026, 3, 1, 1), BRT, -1)).toBe(brt(2026, 2, 28));
  });

  it('não depende do fuso da máquina: fuso positivo', () => {
    const tokyo = 540;
    expect(dayKey(at(tokyo, 2026, 12, 17, 3), tokyo)).toBe('2026-12-17');
    expect(startOfLocalDay(at(tokyo, 2026, 12, 17, 3), tokyo)).toBe(at(tokyo, 2026, 12, 17));
  });
});

describe('semana de segunda a domingo', () => {
  it('quinta-feira cai na semana que começa na segunda', () => {
    expect(startOfWeek(brt(2026, 12, 17, 10), BRT)).toBe(brt(2026, 12, 14));
  });

  it('segunda 00h00 em ponto já é a semana nova', () => {
    expect(startOfWeek(brt(2026, 12, 14), BRT)).toBe(brt(2026, 12, 14));
  });

  it('domingo 23h59 ainda é a semana que começou na segunda anterior', () => {
    expect(startOfWeek(brt(2026, 12, 20, 23, 59, 59, 999), BRT)).toBe(brt(2026, 12, 14));
  });

  it('domingo 22h em Brasília (segunda em UTC) continua na semana local', () => {
    expect(startOfWeek(brt(2026, 12, 20, 22), BRT)).toBe(brt(2026, 12, 14));
  });

  it('semana que atravessa o ano', () => {
    expect(startOfWeek(brt(2027, 1, 2), BRT)).toBe(brt(2026, 12, 28));
    expect(weekRange(brt(2027, 1, 2), BRT)).toEqual({
      from: brt(2026, 12, 28),
      to: brt(2027, 1, 4),
    });
  });

  it('semanas anteriores', () => {
    const now = brt(2026, 12, 17, 10);
    expect(weekRange(now, BRT, 0)).toEqual({ from: brt(2026, 12, 14), to: brt(2026, 12, 21) });
    expect(weekRange(now, BRT, 1)).toEqual({ from: brt(2026, 12, 7), to: brt(2026, 12, 14) });
    expect(weekRange(now, BRT, 2)).toEqual({ from: brt(2026, 11, 30), to: brt(2026, 12, 7) });
  });
});

describe('localDays', () => {
  it('lista os dias que encostam no intervalo, com limites do dia inteiro', () => {
    const days = localDays({ from: brt(2026, 12, 14, 15), to: brt(2026, 12, 16, 1) }, BRT);
    expect(days.map((d) => d.day)).toEqual(['2026-12-14', '2026-12-15', '2026-12-16']);
    expect(days[0]).toEqual({ day: '2026-12-14', from: brt(2026, 12, 14), to: brt(2026, 12, 15) });
  });

  it('fim exclusivo: termina na meia-noite, não inclui o dia seguinte', () => {
    const days = localDays({ from: brt(2026, 12, 14), to: brt(2026, 12, 21) }, BRT);
    expect(days).toHaveLength(7);
    expect(days[6].day).toBe('2026-12-20');
  });

  it('intervalo vazio ou invertido', () => {
    expect(localDays({ from: 10, to: 10 }, BRT)).toEqual([]);
    expect(localDays({ from: 10, to: 5 }, BRT)).toEqual([]);
  });
});

describe('resolvePeriod', () => {
  const now = brt(2026, 12, 17, 15, 30);

  it('semana atual: de segunda até agora, comparando com o mesmo trecho da anterior', () => {
    const p = resolvePeriod('this_week', now, BRT, null)!;
    expect(p.range).toEqual({ from: brt(2026, 12, 14), to: now });
    expect(p.nominalEnd).toBe(brt(2026, 12, 21));
    expect(p.compare).toEqual({ from: brt(2026, 12, 7), to: brt(2026, 12, 10, 15, 30) });
  });

  it('semana atual na segunda 00h00: intervalo vazio e comparação vazia', () => {
    const monday = brt(2026, 12, 14);
    const p = resolvePeriod('this_week', monday, BRT, null)!;
    expect(p.range).toEqual({ from: monday, to: monday });
    expect(p.compare).toEqual({ from: brt(2026, 12, 7), to: brt(2026, 12, 7) });
  });

  it('semana anterior: semana cheia, comparando com a retrasada', () => {
    const p = resolvePeriod('last_week', now, BRT, null)!;
    expect(p.range).toEqual({ from: brt(2026, 12, 7), to: brt(2026, 12, 14) });
    expect(p.compare).toEqual({ from: brt(2026, 11, 30), to: brt(2026, 12, 7) });
    expect(p.range.to - p.range.from).toBe(7 * DAY_MS);
  });

  it('contrato: do effectiveAt até agora, com o fim da trava e sem comparação', () => {
    const contract = { effectiveAt: brt(2026, 12, 2, 9), lockedUntil: brt(2026, 12, 23, 9) };
    const p = resolvePeriod('contract', now, BRT, contract)!;
    expect(p.range).toEqual({ from: contract.effectiveAt, to: now });
    expect(p.nominalEnd).toBe(contract.lockedUntil);
    expect(p.compare).toBeNull();
  });

  it('contrato com trava já vencida continua indo até agora', () => {
    const contract = { effectiveAt: brt(2026, 11, 1), lockedUntil: brt(2026, 11, 22) };
    expect(resolvePeriod('contract', now, BRT, contract)!.range.to).toBe(now);
  });

  it('sem contrato (ou contrato que ainda não vale) não há período', () => {
    expect(resolvePeriod('contract', now, BRT, null)).toBeNull();
    expect(
      resolvePeriod('contract', now, BRT, { effectiveAt: now + 1, lockedUntil: now + 2 }),
    ).toBeNull();
  });
});
