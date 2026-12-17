import type { Contract } from '@/core/rules-engine';

import {
  contractToRow,
  normalizeChange,
  rowToContract,
  rowsToContracts,
  sameTargets,
  type ContractRow,
} from './mapping';

const base: ContractRow = {
  id: 'c1',
  appsJson: '["kwai","tiktok"]',
  contentJson: '["youtube_shorts"]',
  effectiveAt: 1000,
  lockedUntil: 2000,
  createdAt: 900,
};

describe('rowToContract', () => {
  it('converte a linha e normaliza a ordem dos alvos', () => {
    expect(rowToContract(base)).toEqual<Contract>({
      id: 'c1',
      apps: ['tiktok', 'kwai'],
      content: ['youtube_shorts'],
      effectiveAt: 1000,
      lockedUntil: 2000,
      createdAt: 900,
    });
  });

  it('aceita listas vazias', () => {
    expect(rowToContract({ ...base, appsJson: '[]', contentJson: '[]' })).toMatchObject({
      apps: [],
      content: [],
    });
  });

  it.each([
    ['JSON quebrado', { appsJson: '["tiktok"' }],
    ['alvo desconhecido', { appsJson: '["facebook"]' }],
    ['não é lista', { contentJson: '"instagram_reels"' }],
    ['null', { contentJson: 'null' }],
    ['lista de números', { appsJson: '[1,2]' }],
  ])('devolve null com %s', (_nome, patch) => {
    expect(rowToContract({ ...base, ...patch })).toBeNull();
  });
});

describe('contractToRow', () => {
  it('ida e volta preserva o contrato', () => {
    const c = rowToContract(base)!;
    expect(rowToContract(contractToRow(c))).toEqual(c);
  });

  it('grava os alvos sem repetição e na ordem fixa', () => {
    const row = contractToRow({
      id: 'x',
      apps: ['kwai', 'tiktok', 'kwai'],
      content: ['youtube_shorts', 'instagram_reels'],
      effectiveAt: 1,
      lockedUntil: 2,
      createdAt: 1,
    });
    expect(row.appsJson).toBe('["tiktok","kwai"]');
    expect(row.contentJson).toBe('["instagram_reels","youtube_shorts"]');
  });
});

describe('rowsToContracts', () => {
  it('ignora a linha corrompida, registra e ordena do mais antigo pro mais novo', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const rows: ContractRow[] = [
      { ...base, id: 'novo', createdAt: 3000 },
      { ...base, id: 'ruim', appsJson: '{' },
      { ...base, id: 'velho', createdAt: 100 },
    ];
    expect(rowsToContracts(rows).map((c) => c.id)).toEqual(['velho', 'novo']);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toContain('ruim');
    warn.mockRestore();
  });
});

describe('normalizeChange e sameTargets', () => {
  it('compara sem ligar pra ordem nem repetição', () => {
    expect(
      sameTargets(
        { apps: ['kwai', 'tiktok'], content: [] },
        { apps: ['tiktok', 'kwai', 'kwai'], content: [] },
      ),
    ).toBe(true);
    expect(
      sameTargets({ apps: ['kwai'], content: [] }, { apps: ['kwai'], content: ['youtube_shorts'] }),
    ).toBe(false);
    expect(normalizeChange({ apps: ['kwai', 'tiktok'], content: [] }).apps).toEqual([
      'tiktok',
      'kwai',
    ]);
  });
});
