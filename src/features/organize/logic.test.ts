import {
  dropIndex,
  hasManualOrder,
  MANUAL_ORDER_LIMIT,
  moveItem,
  parseCollapsed,
  sectionKey,
  serializeCollapsed,
  shiftFor,
  sortByManualOrder,
  toggleKey,
} from './logic';

const item = (id: string, sortOrder: number | undefined, createdAt = 1) => ({
  id,
  sortOrder,
  createdAt,
});
const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : 1);

describe('ordem manual', () => {
  it('sem posição manual usa o fallback (prioridade e prazo)', () => {
    const list = [item('b', 1.7e12), item('a', 1.7e12 + 5)];
    expect(hasManualOrder(list)).toBe(false);
    expect(sortByManualOrder(list, byId).map((i) => i.id)).toEqual(['a', 'b']);
  });

  it('com posição manual ela manda e as novas vão pro fim por criação', () => {
    const list = [
      item('novo2', 1.7e12, 30),
      item('b', 0, 10),
      item('novo1', 1.7e12, 20),
      item('a', 1, 5),
    ];
    expect(hasManualOrder(list)).toBe(true);
    expect(sortByManualOrder(list, byId).map((i) => i.id)).toEqual(['b', 'a', 'novo1', 'novo2']);
  });

  it('o limite separa posição manual de instante de criação', () => {
    expect(hasManualOrder([item('x', MANUAL_ORDER_LIMIT - 1)])).toBe(true);
    expect(hasManualOrder([item('x', MANUAL_ORDER_LIMIT)])).toBe(false);
    expect(hasManualOrder([item('x', undefined)])).toBe(false);
  });

  it('não muta a lista de entrada', () => {
    const list = [item('b', 1), item('a', 0)];
    sortByManualOrder(list, byId);
    expect(list.map((i) => i.id)).toEqual(['b', 'a']);
  });
});

describe('moveItem', () => {
  it('move pra frente e pra trás', () => {
    expect(moveItem(['a', 'b', 'c', 'd'], 0, 2)).toEqual(['b', 'c', 'a', 'd']);
    expect(moveItem(['a', 'b', 'c', 'd'], 3, 1)).toEqual(['a', 'd', 'b', 'c']);
  });
  it('índice igual ou fora da lista não muda nada', () => {
    expect(moveItem(['a', 'b'], 1, 1)).toEqual(['a', 'b']);
    expect(moveItem(['a', 'b'], 5, 0)).toEqual(['a', 'b']);
    expect(moveItem(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
  });
});

describe('dropIndex e shiftFor', () => {
  const heights = [50, 100, 50, 100]; // começos: 0, 50, 150, 200; fim 300

  it('sem arrastar o item continua onde está', () => {
    expect(dropIndex(heights, 1, 0)).toBe(1);
  });
  it('arrastar pra baixo passa pelo centro do vizinho', () => {
    // item 0 (centro em 25): +100 leva o centro a 125, dentro do item 1 (50-150)
    expect(dropIndex(heights, 0, 100)).toBe(1);
    expect(dropIndex(heights, 0, 140)).toBe(2);
  });
  it('arrastar pra cima', () => {
    expect(dropIndex(heights, 3, -120)).toBe(1); // centro 250-120=130
    expect(dropIndex(heights, 3, -500)).toBe(0);
  });
  it('não passa dos extremos', () => {
    expect(dropIndex(heights, 0, 9999)).toBe(3);
    expect(dropIndex([], 0, 10)).toBe(0);
  });
  it('vizinhos abrem espaço na direção contrária', () => {
    // arrasta o 0 até a posição 2: 1 e 2 sobem a altura do 0
    expect(shiftFor(heights, 1, 0, 2)).toBe(-50);
    expect(shiftFor(heights, 2, 0, 2)).toBe(-50);
    expect(shiftFor(heights, 3, 0, 2)).toBe(0);
    // arrasta o 3 até a posição 1: 1 e 2 descem a altura do 3
    expect(shiftFor(heights, 1, 3, 1)).toBe(100);
    expect(shiftFor(heights, 2, 3, 1)).toBe(100);
    expect(shiftFor(heights, 0, 3, 1)).toBe(0);
  });
});

describe('seções recolhidas', () => {
  it('chaves por seção e por grupo sem seção', () => {
    expect(sectionKey('s1', 'p1')).toBe('section:s1');
    expect(sectionKey(null, 'p1')).toBe('loose:p1');
  });
  it('lê e grava ida e volta', () => {
    const set = new Set(['section:a', 'loose:p']);
    expect(parseCollapsed(serializeCollapsed(set))).toEqual(set);
  });
  it('valor estranho vira vazio', () => {
    expect(parseCollapsed(null).size).toBe(0);
    expect(parseCollapsed('{{').size).toBe(0);
    expect(parseCollapsed('{"a":1}').size).toBe(0);
    expect([...parseCollapsed('["a", 3, null, "b"]')]).toEqual(['a', 'b']);
  });
  it('alterna sem mutar', () => {
    const base = new Set(['a']);
    const next = toggleKey(base, 'b');
    expect([...next].sort()).toEqual(['a', 'b']);
    expect([...base]).toEqual(['a']);
    expect(toggleKey(next, 'a').has('a')).toBe(false);
  });
});
