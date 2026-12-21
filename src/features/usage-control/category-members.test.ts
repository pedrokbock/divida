import { categoryMembers } from './category-members';

const installed = [
  { package: 'com.b', label: 'Beta', icon: 'x' },
  { package: 'com.a', label: 'alfa' },
  { package: 'com.c', label: 'Carta' },
];

describe('categoryMembers', () => {
  it('separa bloqueados e isentos, em ordem de nome', () => {
    const r = categoryMembers(
      'social',
      [
        { packageName: 'com.b', category: 'social' },
        { packageName: 'com.a', category: 'social' },
        { packageName: 'com.c', category: 'social', exempt: true },
        { packageName: 'com.z', category: 'social' },
        { packageName: 'com.d', category: 'game' },
      ],
      installed,
    );
    expect(r.blocked.map((m) => m.label)).toEqual(['alfa', 'Beta']);
    expect(r.blocked[1].icon).toBe('x');
    expect(r.exempt.map((m) => m.packageName)).toEqual(['com.c']);
  });
  it('sem instalados, nada', () => {
    const r = categoryMembers('social', [{ packageName: 'com.a', category: 'social' }], []);
    expect(r).toEqual({ blocked: [], exempt: [] });
  });
});
