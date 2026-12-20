import { computeDueAt, dueAtFor } from './index';
import { localParts, localToInstant } from './time';

// Os testes usam fuso explícito e instantes construídos com Date.UTC, então passam
// em qualquer fuso da máquina (o CI roda em UTC; o Pedro em UTC-3).
const BRT = -180;
const HOUR = 60 * 60 * 1000;

/** Instante de um horário de Brasília (UTC-3). `month` vai de 0 a 11. */
function br(year: number, month: number, day: number, h = 0, min = 0, s = 0, ms = 0): number {
  return Date.UTC(year, month, day, h + 3, min, s, ms);
}

function dueOf(result: ReturnType<typeof computeDueAt>): number {
  if (!result.ok) throw new Error(`esperava ok, veio erro: ${result.error}`);
  if (result.value === null) throw new Error('esperava um prazo, veio tarefa sem data');
  return result.value;
}

describe('computeDueAt: fim do dia', () => {
  const endOf17 = br(2026, 11, 17, 23, 59, 59, 999);

  it('vence às 23:59:59.999 local do dia da criação', () => {
    const due = dueOf(
      computeDueAt({ title: 'Relatório', kind: 'end_of_day' }, br(2026, 11, 17, 10), BRT),
    );
    expect(due).toBe(endOf17);
    expect(due).toBe(Date.UTC(2026, 11, 18, 2, 59, 59, 999));
  });

  it('criada à meia-noite em ponto vale o mesmo dia', () => {
    expect(dueOf(computeDueAt({ title: 'x', kind: 'end_of_day' }, br(2026, 11, 17, 0), BRT))).toBe(
      endOf17,
    );
  });

  it('criada às 22:59:59.999 ainda vale o mesmo dia', () => {
    const now = br(2026, 11, 17, 22, 59, 59, 999);
    expect(dueOf(computeDueAt({ title: 'x', kind: 'end_of_day' }, now, BRT))).toBe(endOf17);
  });

  it('criada às 23:00 em ponto vale o fim do dia seguinte', () => {
    const now = br(2026, 11, 17, 23, 0);
    expect(dueOf(computeDueAt({ title: 'x', kind: 'end_of_day' }, now, BRT))).toBe(
      br(2026, 11, 18, 23, 59, 59, 999),
    );
  });

  it('criada às 23:59:59.999 também vale o dia seguinte', () => {
    const now = br(2026, 11, 17, 23, 59, 59, 999);
    expect(dueOf(computeDueAt({ title: 'x', kind: 'end_of_day' }, now, BRT))).toBe(
      br(2026, 11, 18, 23, 59, 59, 999),
    );
  });

  it('usa o dia local, não o dia UTC (22h em Brasília já é o dia seguinte em UTC)', () => {
    const now = br(2026, 11, 17, 22, 0); // 01:00 UTC do dia 18
    expect(new Date(now).getUTCDate()).toBe(18);
    expect(dueOf(computeDueAt({ title: 'x', kind: 'end_of_day' }, now, BRT))).toBe(endOf17);
  });

  it('vira o mês e o ano quando criada tarde no último dia do ano', () => {
    const now = br(2026, 11, 31, 23, 30);
    expect(dueOf(computeDueAt({ title: 'x', kind: 'end_of_day' }, now, BRT))).toBe(
      br(2027, 0, 1, 23, 59, 59, 999),
    );
  });

  it('funciona em UTC e em fuso positivo', () => {
    const now = Date.UTC(2026, 11, 17, 12);
    expect(dueOf(computeDueAt({ title: 'x', kind: 'end_of_day' }, now, 0))).toBe(
      Date.UTC(2026, 11, 17, 23, 59, 59, 999),
    );
    // Índia (UTC+5:30): 12:00 UTC = 17:30 local.
    expect(dueOf(computeDueAt({ title: 'x', kind: 'end_of_day' }, now, 330))).toBe(
      Date.UTC(2026, 11, 17, 23, 59, 59, 999) - 330 * 60 * 1000,
    );
  });

  it('a trava de 1h de uma tarefa criada às 22:59 acaba antes do vencimento', () => {
    const now = br(2026, 11, 17, 22, 59);
    const due = dueOf(computeDueAt({ title: 'x', kind: 'end_of_day' }, now, BRT));
    expect(now + HOUR).toBeLessThan(due);
  });
});

describe('computeDueAt: com horário', () => {
  const now = br(2026, 11, 17, 10);

  it('aceita prazo depois da primeira hora', () => {
    expect(
      dueOf(computeDueAt({ title: 'Dentista', kind: 'timed', dueAt: now + HOUR + 1 }, now, BRT)),
    ).toBe(now + HOUR + 1);
    expect(
      dueOf(
        computeDueAt({ title: 'Dentista', kind: 'timed', dueAt: br(2026, 11, 20, 15) }, now, BRT),
      ),
    ).toBe(br(2026, 11, 20, 15));
  });

  it('recusa prazo exatamente em 1h (nasceria vencendo no fim do rascunho)', () => {
    const result = computeDueAt({ title: 'x', kind: 'timed', dueAt: now + HOUR }, now, BRT);
    expect(result).toEqual({
      ok: false,
      error: 'O horário precisa ser pelo menos 1 hora depois de agora.',
    });
  });

  it('recusa prazo no passado ou dentro da primeira hora', () => {
    expect(computeDueAt({ title: 'x', kind: 'timed', dueAt: now - 1 }, now, BRT).ok).toBe(false);
    expect(
      computeDueAt({ title: 'x', kind: 'timed', dueAt: now + 30 * 60 * 1000 }, now, BRT).ok,
    ).toBe(false);
  });

  it('recusa prazo inválido', () => {
    const result = computeDueAt({ title: 'x', kind: 'timed', dueAt: Number.NaN }, now, BRT);
    expect(result).toEqual({ ok: false, error: 'Escolha um horário válido para a tarefa.' });
    expect(computeDueAt({ title: 'x', kind: 'timed', dueAt: Infinity }, now, BRT).ok).toBe(false);
  });
});

describe('computeDueAt: título', () => {
  const now = br(2026, 11, 17, 10);

  it.each(['', '   ', '\n\t '])('recusa título vazio (%j)', (title) => {
    const expected = { ok: false, error: 'A tarefa precisa de um título.' };
    expect(computeDueAt({ title, kind: 'end_of_day' }, now, BRT)).toEqual(expected);
    expect(computeDueAt({ title, kind: 'timed', dueAt: now + 2 * HOUR }, now, BRT)).toEqual(
      expected,
    );
  });

  it('aceita título com espaços nas pontas', () => {
    expect(computeDueAt({ title: '  Ligar  ', kind: 'end_of_day' }, now, BRT).ok).toBe(true);
  });
});

describe('dueAtFor: prévia sem título', () => {
  const now = br(2026, 11, 17, 10);

  it('calcula o mesmo vencimento de computeDueAt, sem pedir título', () => {
    expect(dueAtFor({ kind: 'end_of_day' }, now, BRT)).toEqual(
      computeDueAt({ title: 'x', kind: 'end_of_day' }, now, BRT),
    );
    const dueAt = now + 2 * HOUR;
    expect(dueAtFor({ kind: 'timed', dueAt }, now, BRT)).toEqual({ ok: true, value: dueAt });
  });

  it('continua recusando horário antes do fim do rascunho', () => {
    expect(dueAtFor({ kind: 'timed', dueAt: now + HOUR }, now, BRT).ok).toBe(false);
  });
});

describe('time: horário local com fuso explícito', () => {
  it('localParts lê as partes locais', () => {
    expect(localParts(br(2026, 11, 17, 22, 30), BRT)).toEqual({
      year: 2026,
      month: 11,
      day: 17,
      hour: 22,
    });
  });

  it('localToInstant é o inverso e normaliza dia além do mês', () => {
    expect(localToInstant(2026, 11, 17, 22, 30, 0, 0, BRT)).toBe(br(2026, 11, 17, 22, 30));
    expect(localToInstant(2026, 11, 32, 0, 0, 0, 0, BRT)).toBe(br(2027, 0, 1));
  });
});
