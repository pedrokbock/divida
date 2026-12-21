import { findDatePhrases } from './date-phrases';

// Sábado 19/12/2026, 10h em Brasília.
const OFFSET = -180;
const NOW = Date.UTC(2026, 11, 19, 13, 0);

const first = (text: string) => findDatePhrases(text, NOW, OFFSET)[0];
const day = (text: string) => first(text)?.dayOffset;
const rec = (text: string) => first(text)?.recurrence;

describe('findDatePhrases: dias relativos', () => {
  it('"daqui a N dias/semanas/meses" e "em N dias"', () => {
    expect(day('pagar daqui a 3 dias')).toBe(3);
    expect(day('daqui 2 dias')).toBe(2);
    expect(day('em 2 semanas')).toBe(14);
    expect(day('daqui a um mês')).toBe(31);
    expect(day('daqui a 2 meses')).toBe(62);
    expect(day('daqui a três dias')).toBe(3);
  });

  it('"dia 15" é hoje ou o próximo dia 15', () => {
    expect(day('dia 19')).toBe(0);
    expect(day('dia 25')).toBe(6);
    expect(day('no dia 15')).toBe(27); // 15/01
    expect(day('dia 31')).toBe(12);
    expect(day('dia 32')).toBeUndefined();
    expect(day('dia 0')).toBeUndefined();
  });

  it('"15 de janeiro" e "dia 10 de dezembro" (vira o ano que vem)', () => {
    expect(day('15 de janeiro')).toBe(27);
    expect(day('dia 20 de dezembro')).toBe(1);
    expect(day('dia 10 de dezembro')).toBe(356);
  });

  it('"próxima semana" e "semana que vem" são a próxima segunda', () => {
    expect(day('revisar próxima semana')).toBe(2);
    expect(day('na semana que vem')).toBe(2);
  });

  it('"fim de semana" é o sábado (hoje, se hoje é sábado)', () => {
    expect(day('limpar o fim de semana')).toBe(0);
    // Quinta 17/12: o sábado é daqui a 2 dias.
    expect(
      findDatePhrases('fim de semana', Date.UTC(2026, 11, 17, 13, 0), OFFSET)[0].dayOffset,
    ).toBe(2);
    // Domingo 20/12: vale hoje.
    expect(
      findDatePhrases('fim de semana', Date.UTC(2026, 11, 20, 13, 0), OFFSET)[0].dayOffset,
    ).toBe(0);
  });

  it('"próximo mês" é o dia 1 do mês seguinte', () => {
    expect(day('próximo mês')).toBe(13);
    expect(day('mês que vem')).toBe(13);
  });

  it('"sexta que vem" e "esta sexta"', () => {
    expect(day('sexta que vem')).toBe(6);
    expect(day('sábado que vem')).toBe(7);
    expect(day('esta sexta')).toBe(6);
    expect(day('nesta segunda')).toBe(2);
  });

  it('o trecho devolvido bate com o texto', () => {
    const text = 'pagar boleto daqui a 3 dias sem falta';
    const p = first(text);
    expect(text.slice(p.start, p.end)).toBe('daqui a 3 dias');
    expect(p.text).toBe('daqui a 3 dias');
  });

  it('não confunde número solto com data', () => {
    expect(findDatePhrases('comprar 2 pães', NOW, OFFSET)).toEqual([]);
    expect(findDatePhrases('estudar em casa', NOW, OFFSET)).toEqual([]);
    expect(findDatePhrases('ler a semana inteira', NOW, OFFSET)).toEqual([]);
  });
});

describe('findDatePhrases: recorrência', () => {
  it('um dia da semana', () => {
    expect(rec('toda segunda')).toEqual([1]);
    expect(rec('toda segunda-feira')).toEqual([1]);
    expect(rec('todo sábado')).toEqual([6]);
    expect(rec('todas as terças')).toEqual([2]);
  });

  it('vários dias da semana', () => {
    expect(rec('todas as segundas e quartas')).toEqual([1, 3]);
    expect(rec('toda segunda, quarta e sexta')).toEqual([1, 3, 5]);
    expect(rec('toda terça, quinta')).toEqual([2, 4]);
  });

  it('todo dia, dias úteis, fim de semana', () => {
    expect(rec('todo dia')).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(rec('todos os dias')).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(rec('nos dias úteis')).toEqual([1, 2, 3, 4, 5]);
    expect(rec('de segunda a sexta')).toEqual([1, 2, 3, 4, 5]);
    expect(rec('todo fim de semana')).toEqual([0, 6]);
    expect(rec('nos fins de semana')).toEqual([0, 6]);
  });

  it('só o trecho da recorrência, sem a palavra seguinte', () => {
    const text = 'estudar toda segunda estudar inglês';
    const p = first(text);
    expect(p.text).toBe('toda segunda');
    expect(p.dayOffset).toBeNull();
  });

  it('não tem frases sobrepostas', () => {
    const list = findDatePhrases('dia 15 de janeiro', NOW, OFFSET);
    expect(list).toHaveLength(1);
    expect(list[0].text).toBe('dia 15 de janeiro');
  });
});
