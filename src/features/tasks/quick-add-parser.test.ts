import { parseQuickAdd } from './quick-add-parser';

// Sábado 19/12/2026, 10h, no fuso do aparelho de teste.
const local = (day: number, hour: number, minute = 0) =>
  new Date(2026, 11, day, hour, minute).getTime();
const NOW = local(19, 10);
const OFFSET = -new Date(NOW).getTimezoneOffset();
const parse = (text: string, known?: Parameters<typeof parseQuickAdd>[3]) =>
  parseQuickAdd(text, NOW, OFFSET, known);
const slices = (text: string) => parse(text).tokens.map((t) => text.slice(t.start, t.end));

describe('parseQuickAdd: exemplo do redesenho', () => {
  const text = 'academia amanhã 18h #Saúde @rotina p1';
  const r = parse(text);

  it('separa título, projeto, etiqueta e prioridade', () => {
    expect(r.title).toBe('academia');
    expect(r.project).toBe('Saúde');
    expect(r.labels).toEqual(['rotina']);
    expect(r.priority).toBe(1);
    expect(r.section).toBeNull();
    expect(r.deadline).toBeNull();
  });

  it('lê a data e hora como tarefa com horário', () => {
    expect(r.kind).toBe('timed');
    expect(r.dueAt).toBe(local(20, 18));
    expect(r.plannedDate).toBe('2026-12-20');
  });

  it('as posições dos tokens são exatas e batem com o texto', () => {
    expect(r.tokens.map((t) => [t.type, t.text])).toEqual([
      ['date', 'amanhã'],
      ['date', '18h'],
      ['project', '#Saúde'],
      ['label', '@rotina'],
      ['priority', 'p1'],
    ]);
    for (const t of r.tokens) expect(text.slice(t.start, t.end)).toBe(t.text);
  });
});

describe('parseQuickAdd: casos simples', () => {
  it('texto vazio', () => {
    const r = parse('');
    expect(r).toMatchObject({ title: '', kind: 'end_of_day', dueAt: null, project: null });
    expect(r.tokens).toEqual([]);
    expect(r.labels).toEqual([]);
  });

  it('só espaços', () => {
    expect(parse('   ').title).toBe('');
  });

  it('texto puro vira fim do dia sem tokens', () => {
    const r = parse('Mandar o relatório');
    expect(r.title).toBe('Mandar o relatório');
    expect(r.kind).toBe('end_of_day');
    expect(r.dueAt).toBeNull();
    expect(r.plannedDate).toBeNull();
    expect(r.tokens).toEqual([]);
  });

  it('só tokens deixa o título vazio', () => {
    const r = parse('#casa @a p2');
    expect(r.title).toBe('');
    expect(r.project).toBe('casa');
    expect(r.labels).toEqual(['a']);
    expect(r.priority).toBe(2);
  });

  it('projeto, seção e etiqueta no meio do texto', () => {
    const r = parse('pagar #Casa /Contas boleto @urgente');
    expect(r.title).toBe('pagar boleto');
    expect(r.project).toBe('Casa');
    expect(r.section).toBe('Contas');
    expect(r.labels).toEqual(['urgente']);
  });

  it('várias etiquetas, sem repetir', () => {
    const r = parse('x @a @b @A');
    expect(r.labels).toEqual(['a', 'b']);
    expect(r.tokens.filter((t) => t.type === 'label')).toHaveLength(3);
  });

  it('p1 a p4 funcionam, em qualquer caixa', () => {
    expect(parse('a p1').priority).toBe(1);
    expect(parse('a P2').priority).toBe(2);
    expect(parse('a p3').priority).toBe(3);
    expect(parse('p4 a').priority).toBe(4);
  });

  it('só a primeira prioridade, projeto e seção valem', () => {
    const r = parse('a p1 p3 #x #y /s1 /s2');
    expect(r.priority).toBe(1);
    expect(r.project).toBe('x');
    expect(r.section).toBe('s1');
    expect(r.title).toBe('a p3 #y /s2');
  });
});

describe('parseQuickAdd: o que não é token', () => {
  it('p5, p0 e palavras com p não são prioridade', () => {
    for (const t of ['a p5', 'a p0', 'a p12', 'a pp1', 'a p1x', 'a ap1']) {
      const r = parse(t);
      expect(r.priority).toBeNull();
      expect(r.title).toBe(t);
    }
  });

  it('e-mail não é etiqueta', () => {
    const r = parse('escrever para joao@exemplo.com');
    expect(r.labels).toEqual([]);
    expect(r.tokens).toEqual([]);
    expect(r.title).toBe('escrever para joao@exemplo.com');
  });

  it('URL com # ou / no meio não vira token', () => {
    const r = parse('ler https://site.com/pagina#secao e a/b');
    expect(r.project).toBeNull();
    expect(r.section).toBeNull();
    expect(r.tokens).toEqual([]);
  });

  it('caminho com várias barras não é seção', () => {
    expect(parse('abrir /usr/bin').section).toBeNull();
  });

  it('marca sem nome é ignorada', () => {
    const r = parse('a # @ / b');
    expect(r.tokens).toEqual([]);
    expect(r.title).toBe('a # @ / b');
  });

  it('marca só com hífens ou sublinhados é ignorada', () => {
    expect(parse('a #--').project).toBeNull();
  });

  it('número solto não é horário', () => {
    const r = parse('comprar 2 pães');
    expect(r.kind).toBe('end_of_day');
    expect(r.title).toBe('comprar 2 pães');
  });
});

describe('parseQuickAdd: pontuação e posições', () => {
  it('pontuação colada fica fora do token', () => {
    const text = 'ligar #Casa, @a. p1!';
    const r = parse(text);
    expect(r.project).toBe('Casa');
    expect(r.labels).toEqual(['a']);
    expect(r.priority).toBe(1);
    expect(slices(text)).toEqual(['#Casa', '@a', 'p1']);
  });

  it('tokens ficam em ordem, sem sobreposição, e batem com o texto', () => {
    const text = '  sexta 9h   reunião #Trabalho   /Semana @x @y p2 {até amanhã 20h}';
    const r = parse(text);
    for (const t of r.tokens) expect(text.slice(t.start, t.end)).toBe(t.text);
    for (let i = 1; i < r.tokens.length; i++) {
      expect(r.tokens[i].start).toBeGreaterThanOrEqual(r.tokens[i - 1].end);
    }
    expect(r.title).toBe('reunião');
  });

  it('espaços do título são normalizados', () => {
    expect(parse('  ler    livro   #x   ').title).toBe('ler livro');
  });

  it('acentos e letras estendidas entram no nome', () => {
    const r = parse('a #Saúde /Ação @coração');
    expect(r.project).toBe('Saúde');
    expect(r.section).toBe('Ação');
    expect(r.labels).toEqual(['coração']);
  });

  it('projeto entre aspas aceita espaço', () => {
    const text = 'a #"Casa nova" b';
    const r = parse(text);
    expect(r.project).toBe('Casa nova');
    expect(r.title).toBe('a b');
    expect(r.tokens[0]).toMatchObject({ type: 'project', start: 2, end: 14 });
  });
});

describe('parseQuickAdd: data e hora', () => {
  it('hora sem dia, ainda hoje', () => {
    const r = parse('ligar pro banco às 18h');
    expect(r.title).toBe('ligar pro banco');
    expect(r.kind).toBe('timed');
    expect(r.dueAt).toBe(local(19, 18));
  });

  it('hora que já passou vira amanhã', () => {
    expect(parse('almoço 8h').dueAt).toBe(local(20, 8));
  });

  it('"sexta 9h"', () => {
    const r = parse('dentista sexta 9h');
    expect(r.title).toBe('dentista');
    expect(r.dueAt).toBe(local(25, 9));
    expect(r.plannedDate).toBe('2026-12-25');
  });

  it('dia futuro sem hora vira 23h59 daquele dia', () => {
    const r = parse('entregar amanhã');
    expect(r.kind).toBe('timed');
    expect(r.dueAt).toBe(local(20, 23, 59));
  });

  it('"hoje" sem hora é fim do dia', () => {
    const r = parse('lavar louça hoje');
    expect(r.kind).toBe('end_of_day');
    expect(r.dueAt).toBeNull();
    expect(r.plannedDate).toBe('2026-12-19');
    expect(r.title).toBe('lavar louça');
  });

  it('data e hora separadas por um token continuam reconhecidas', () => {
    const r = parse('amanhã #x 18h treinar');
    expect(r.title).toBe('treinar');
    expect(r.dueAt).toBe(local(20, 18));
  });

  it('data dentro de projeto ou etiqueta não vira data', () => {
    const r = parse('revisar #amanhã @18h');
    expect(r.project).toBe('amanhã');
    expect(r.labels).toEqual(['18h']);
    expect(r.kind).toBe('end_of_day');
    expect(r.tokens.every((t) => t.type !== 'date')).toBe(true);
  });
});

describe('parseQuickAdd: prazo entre chaves', () => {
  it('lê o prazo e tira do título', () => {
    const text = 'relatório amanhã 10h {sexta 20h} p1';
    const r = parse(text);
    expect(r.title).toBe('relatório');
    expect(r.dueAt).toBe(local(20, 10));
    expect(r.deadline).toBe(local(25, 20));
    expect(r.priority).toBe(1);
    const d = r.tokens.find((t) => t.type === 'deadline');
    expect(d?.text).toBe('{sexta 20h}');
    expect(text.slice(d!.start, d!.end)).toBe('{sexta 20h}');
  });

  it('o texto das chaves não vira data da tarefa', () => {
    const r = parse('estudar {amanhã 18h}');
    expect(r.kind).toBe('end_of_day');
    expect(r.dueAt).toBeNull();
    expect(r.deadline).toBe(local(20, 18));
  });

  it('prazo só com o dia vale 23h59', () => {
    expect(parse('a {amanhã}').deadline).toBe(local(20, 23, 59));
    expect(parse('a {hoje}').deadline).toBe(local(19, 23, 59));
    expect(parse('a {fim do dia}').deadline).toBe(local(19, 23, 59));
  });

  it('chaves que não são data ficam no título', () => {
    const r = parse('usar {variavel} agora');
    expect(r.deadline).toBeNull();
    expect(r.tokens).toEqual([]);
    expect(r.title).toBe('usar {variavel} agora');
  });

  it('chaves vazias ou sem fechar são ignoradas', () => {
    expect(parse('a {}').deadline).toBeNull();
    expect(parse('a {amanhã').deadline).toBeNull();
  });

  it('marcas dentro das chaves não viram tokens', () => {
    const r = parse('a {amanhã #x}');
    expect(r.project).toBeNull();
  });
});

describe('parseQuickAdd: nomes conhecidos', () => {
  const known = {
    projects: ['Saúde', 'Casa Nova'],
    sections: ['Treino'],
    labels: ['Rotina'],
  };

  it('casa sem diferenciar caixa nem acento e devolve o nome existente', () => {
    const r = parse('a #saude /treino @ROTINA', known);
    expect(r.project).toBe('Saúde');
    expect(r.section).toBe('Treino');
    expect(r.labels).toEqual(['Rotina']);
  });

  it('nome desconhecido volta como foi digitado', () => {
    const r = parse('a #Outro @nova', known);
    expect(r.project).toBe('Outro');
    expect(r.labels).toEqual(['nova']);
  });

  it('entre aspas também casa', () => {
    expect(parse('a #"casa nova"', known).project).toBe('Casa Nova');
  });

  it('etiquetas repetidas por caixa ou acento viram uma só', () => {
    expect(parse('a @rotina @Rotina', known).labels).toEqual(['Rotina']);
  });
});

describe('parseQuickAdd: frases de data ampliadas', () => {
  it('"daqui a 3 dias" vira prazo às 23h59 daquele dia', () => {
    const r = parse('pagar boleto daqui a 3 dias');
    expect(r.title).toBe('pagar boleto');
    expect(r.plannedDate).toBe('2026-12-22');
    expect(r.kind).toBe('timed');
    expect(r.dueAt).toBe(local(22, 23, 59));
    expect(r.tokens.map((t) => [t.type, t.text])).toEqual([['date', 'daqui a 3 dias']]);
  });

  it('"dia 25 às 14h" junta o dia da frase com a hora do leitor da voz', () => {
    const r = parse('reunião dia 25 às 14h');
    expect(r.title).toBe('reunião');
    expect(r.kind).toBe('timed');
    expect(r.dueAt).toBe(local(25, 14));
    expect(r.plannedDate).toBe('2026-12-25');
  });

  it('"próxima semana" é a próxima segunda', () => {
    const r = parse('planejar próxima semana');
    expect(r.title).toBe('planejar');
    expect(r.plannedDate).toBe('2026-12-21');
  });

  it('"fim de semana" num sábado vale hoje (fim do dia)', () => {
    const r = parse('limpar a casa fim de semana');
    expect(r.kind).toBe('end_of_day');
    expect(r.plannedDate).toBe('2026-12-19');
  });
});

describe('parseQuickAdd: recorrência', () => {
  const text = 'academia toda segunda 18h #Saúde p1';
  const r = parse(text);

  it('lê os dias, a hora e o resto do padrão', () => {
    expect(r.title).toBe('academia');
    expect(r.recurrence).toEqual([1]);
    expect(r.time).toEqual({ hour: 18, minute: 0 });
    expect(r.project).toBe('Saúde');
    expect(r.priority).toBe(1);
  });

  it('a recorrência não vira data da tarefa', () => {
    expect(r.plannedDate).toBeNull();
    expect(r.dueAt).toBeNull();
    expect(r.tokens.map((t) => [t.type, t.text])).toEqual([
      ['recurrence', 'toda segunda'],
      ['date', '18h'],
      ['project', '#Saúde'],
      ['priority', 'p1'],
    ]);
  });

  it('"todo dia" sem hora', () => {
    const d = parse('beber água todo dia');
    expect(d.title).toBe('beber água');
    expect(d.recurrence).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(d.time).toBeNull();
  });
});

describe('parseQuickAdd: desligar um trecho reconhecido', () => {
  it('trecho desligado volta pro título e deixa de valer', () => {
    const r = parseQuickAdd('reunião amanhã 18h', NOW, OFFSET, undefined, ['amanhã']);
    expect(r.title).toBe('reunião amanhã');
    expect(r.tokens.map((t) => t.text)).toEqual(['18h']);
    expect(r.plannedDate).not.toBe('2026-12-20');
  });

  it('desligar #projeto e p1', () => {
    const r = parseQuickAdd('ler #livro p1', NOW, OFFSET, undefined, ['#livro', 'P1']);
    expect(r.title).toBe('ler #livro p1');
    expect(r.project).toBeNull();
    expect(r.priority).toBeNull();
    expect(r.tokens).toEqual([]);
  });

  it('desligar a recorrência', () => {
    const r = parseQuickAdd('estudar toda segunda', NOW, OFFSET, undefined, ['toda segunda']);
    expect(r.recurrence).toBeNull();
    expect(r.title).toBe('estudar toda segunda');
  });

  it('sem nada desligado, o resultado é o mesmo', () => {
    expect(parseQuickAdd('ler p2', NOW, OFFSET, undefined, [])).toEqual(parse('ler p2'));
  });
});
