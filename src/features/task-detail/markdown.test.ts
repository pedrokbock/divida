import { parseInline, parseMarkdown } from './markdown';

describe('parseInline', () => {
  it('negrito, itálico e código', () => {
    expect(parseInline('um **forte** e *leve* e `x=1`')).toEqual([
      { text: 'um ' },
      { text: 'forte', bold: true },
      { text: ' e ' },
      { text: 'leve', italic: true },
      { text: ' e ' },
      { text: 'x=1', code: true },
    ]);
  });

  it('link com texto e link solto sem a pontuação final', () => {
    expect(parseInline('veja [o site](https://exemplo.com/a) ou https://b.com/x.')).toEqual([
      { text: 'veja ' },
      { text: 'o site', href: 'https://exemplo.com/a' },
      { text: ' ou ' },
      { text: 'https://b.com/x', href: 'https://b.com/x' },
      { text: '.' },
    ]);
  });

  it('link com esquema perigoso vira texto puro', () => {
    const all = parseInline('[x](javascript:alert(1))');
    expect(all.some((i) => i.href !== undefined)).toBe(false);
    expect(all.map((i) => i.text).join('')).toBe('[x](javascript:alert(1))');
  });

  it('marcação sem par fica como texto', () => {
    expect(parseInline('2 * 3 = 6 e **aberto')).toEqual([{ text: '2 * 3 = 6 e **aberto' }]);
  });

  it('texto vazio devolve um trecho vazio', () => {
    expect(parseInline('')).toEqual([{ text: '' }]);
  });
});

describe('parseMarkdown', () => {
  it('parágrafos separados por linha em branco; quebra simples continua o parágrafo', () => {
    const blocks = parseMarkdown('primeira\nlinha\n\nsegundo');
    expect(blocks).toEqual([
      { type: 'paragraph', inlines: [{ text: 'primeira\nlinha' }] },
      { type: 'paragraph', inlines: [{ text: 'segundo' }] },
    ]);
  });

  it('títulos, listas e lista numerada', () => {
    const blocks = parseMarkdown('# Plano\n- a\n* b\n1. um\n2) dois');
    expect(blocks.map((b) => b.type)).toEqual(['heading', 'bullet', 'bullet', 'number', 'number']);
    expect(blocks[0]).toMatchObject({ level: 1 });
    expect(blocks[4]).toMatchObject({ index: 2 });
  });

  it('caixas de seleção', () => {
    const blocks = parseMarkdown('- [ ] fazer\n- [x] feito');
    expect(blocks).toEqual([
      { type: 'bullet', checked: false, inlines: [{ text: 'fazer' }] },
      { type: 'bullet', checked: true, inlines: [{ text: 'feito' }] },
    ]);
  });

  it('bloco de código guarda o texto sem interpretar', () => {
    const blocks = parseMarkdown('antes\n```\n**não** negrito\n- nem lista\n```\ndepois');
    expect(blocks).toEqual([
      { type: 'paragraph', inlines: [{ text: 'antes' }] },
      { type: 'code', text: '**não** negrito\n- nem lista' },
      { type: 'paragraph', inlines: [{ text: 'depois' }] },
    ]);
  });

  it('bloco de código sem fechar vai até o fim', () => {
    expect(parseMarkdown('```\nabc')).toEqual([{ type: 'code', text: 'abc' }]);
  });

  it('texto vazio não gera blocos', () => {
    expect(parseMarkdown('  \n\n')).toEqual([]);
  });
});
