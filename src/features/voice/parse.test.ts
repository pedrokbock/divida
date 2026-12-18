import { parseDictation } from './parse';

const BRT = -180;
/** Instante de um horário local de Brasília. */
const local = (y: number, mo: number, d: number, h: number, mi = 0) =>
  Date.UTC(y, mo - 1, d, h, mi) + 180 * 60 * 1000;

// Quinta-feira, 17/12/2026, 10h em Brasília.
const NOW = local(2026, 12, 17, 10);

describe('parseDictation', () => {
  it('sem pista: só o título, sem tipo nem prazo', () => {
    const r = parseDictation('comprar 2 pães', NOW, BRT);
    expect(r).toEqual({
      title: 'Comprar 2 pães',
      kind: null,
      dueAt: null,
      dayOffset: null,
      time: null,
      matches: [],
    });
  });

  it('"até as 18h" vira tarefa com horário hoje', () => {
    const r = parseDictation('ligar pro dentista até as 18h', NOW, BRT);
    expect(r.title).toBe('Ligar pro dentista');
    expect(r.kind).toBe('timed');
    expect(r.time).toEqual({ hour: 18, minute: 0 });
    expect(r.dueAt).toBe(local(2026, 12, 17, 18));
    expect(r.matches).toEqual(['até as 18h']);
  });

  it('aceita 18h30, 18:30 e "18 horas"', () => {
    expect(parseDictation('pagar boleto às 18h30', NOW, BRT).dueAt).toBe(
      local(2026, 12, 17, 18, 30),
    );
    expect(parseDictation('pagar boleto 18:30', NOW, BRT).dueAt).toBe(local(2026, 12, 17, 18, 30));
    expect(parseDictation('pagar boleto às 18 horas', NOW, BRT).time).toEqual({
      hour: 18,
      minute: 0,
    });
  });

  it('"6 da tarde" e "9 e meia da noite"', () => {
    expect(parseDictation('treinar às 6 da tarde', NOW, BRT).time).toEqual({ hour: 18, minute: 0 });
    const r = parseDictation('ler às 9 e meia da noite', NOW, BRT);
    expect(r.time).toEqual({ hour: 21, minute: 30 });
    expect(r.title).toBe('Ler');
  });

  it('meio-dia é 12h; meia-noite é fim do dia', () => {
    expect(parseDictation('almoçar com a Ana ao meio-dia', NOW, BRT).time).toEqual({
      hour: 12,
      minute: 0,
    });
    const r = parseDictation('entregar relatório até meia-noite', NOW, BRT);
    expect(r.kind).toBe('end_of_day');
    expect(r.title).toBe('Entregar relatório');
  });

  it('horário já passado hoje, sem dia dito, sugere amanhã', () => {
    const r = parseDictation('correr às 7h', NOW, BRT);
    expect(r.dayOffset).toBe(1);
    expect(r.dueAt).toBe(local(2026, 12, 18, 7));
  });

  it('"amanhã às 9h"', () => {
    const r = parseDictation('amanhã às 9h revisar contrato', NOW, BRT);
    expect(r.title).toBe('Revisar contrato');
    expect(r.dueAt).toBe(local(2026, 12, 18, 9));
    expect(r.matches).toEqual(['amanhã', 'às 9h']);
  });

  it('"fim do dia" e "hoje" sugerem fim do dia, sem dueAt', () => {
    for (const text of ['estudar até o fim do dia', 'estudar hoje', 'estudar até o final do dia']) {
      const r = parseDictation(text, NOW, BRT);
      expect(r.kind).toBe('end_of_day');
      expect(r.dueAt).toBeNull();
      expect(r.title).toBe('Estudar');
    }
  });

  it('dia futuro sem horário: com horário às 23h59 daquele dia', () => {
    const r = parseDictation('lavar o carro amanhã', NOW, BRT);
    expect(r.kind).toBe('timed');
    expect(r.dueAt).toBe(local(2026, 12, 18, 23, 59));
    expect(parseDictation('mercado depois de amanhã', NOW, BRT).dayOffset).toBe(2);
  });

  it('dia da semana: próxima ocorrência, hoje conta; "próxima" pula hoje', () => {
    expect(parseDictation('reunião na sexta às 14h', NOW, BRT).dueAt).toBe(local(2026, 12, 18, 14));
    expect(parseDictation('academia segunda-feira', NOW, BRT).dayOffset).toBe(4);
    expect(parseDictation('pagar aluguel quinta', NOW, BRT).dayOffset).toBe(0);
    expect(parseDictation('pagar aluguel na próxima quinta', NOW, BRT).dayOffset).toBe(7);
  });

  it('não confunde número solto ou "as 2" com horário', () => {
    const r = parseDictation('pegar as 2 caixas às 15h', NOW, BRT);
    expect(r.time).toEqual({ hour: 15, minute: 0 });
    expect(r.title).toBe('Pegar as 2 caixas');
  });

  it('ignora horário inválido', () => {
    expect(parseDictation('algo às 25h', NOW, BRT).kind).toBeNull();
  });

  it('respeita o fuso informado, não o da máquina', () => {
    // Mesmo instante, em UTC: são 13h, então "às 12h" já passou.
    expect(parseDictation('x às 12h', NOW, 0).dayOffset).toBe(1);
    expect(parseDictation('x às 12h', NOW, BRT).dayOffset).toBe(0);
  });
});
