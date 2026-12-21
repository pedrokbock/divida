import { legacyRules, type AppRule, type Contract } from '@/core/rules-engine';

import {
  contractToRow,
  hasAnyRule,
  rowToContract,
  rowsToContracts,
  sameChange,
  type ContractRow,
} from './mapping';

const insta: AppRule = {
  packageName: 'com.instagram.android',
  label: 'Instagram',
  scope: 'short_video',
  when: 'always',
};
const whats: AppRule = {
  packageName: 'com.whatsapp',
  label: 'WhatsApp',
  scope: 'app',
  when: 'debt',
};

// Linha do formato antigo (antes de 18/12/2026): alvos fixos, sem regras.
const legacy: ContractRow = {
  id: 'c1',
  appsJson: '["kwai","tiktok"]',
  contentJson: '["youtube_shorts"]',
  rulesJson: null,
  categoryRulesJson: null,
  timeLimitsJson: null,
  effectiveAt: 1000,
  lockedUntil: 2000,
  createdAt: 900,
};

const modern: ContractRow = {
  ...legacy,
  appsJson: '[]',
  contentJson: '[]',
  rulesJson: JSON.stringify([whats, insta]),
};

describe('rowToContract', () => {
  it('linha antiga vira regras "com dívida" na ordem canônica', () => {
    expect(rowToContract(legacy)).toEqual<Contract>({
      id: 'c1',
      rules: legacyRules(['tiktok', 'kwai'], ['youtube_shorts']),
      effectiveAt: 1000,
      lockedUntil: 2000,
      createdAt: 900,
    });
    expect(rowToContract(legacy)!.rules.every((r) => r.when === 'debt')).toBe(true);
  });

  it('linha nova lê as regras e põe na ordem do pacote', () => {
    expect(rowToContract(modern)!.rules).toEqual([insta, whats]);
  });

  it('aceita listas vazias', () => {
    expect(rowToContract({ ...legacy, appsJson: '[]', contentJson: '[]' })?.rules).toEqual([]);
    expect(rowToContract({ ...modern, rulesJson: '[]' })?.rules).toEqual([]);
  });

  it.each([
    ['JSON antigo quebrado', { appsJson: '["tiktok"' }],
    ['alvo antigo desconhecido', { appsJson: '["facebook"]' }],
    ['lista antiga de números', { appsJson: '[1,2]' }],
  ])('devolve null com %s', (_nome, patch) => {
    expect(rowToContract({ ...legacy, ...patch })).toBeNull();
  });

  it.each([
    ['regras quebradas', '[{'],
    ['alcance inválido', JSON.stringify([{ ...whats, scope: 'feed' }])],
    ['só vídeo curto em app sem detector', JSON.stringify([{ ...whats, scope: 'short_video' }])],
    ['app repetido', JSON.stringify([whats, whats])],
    ['app protegido', JSON.stringify([{ ...whats, packageName: 'com.android.settings' }])],
  ])('devolve null com %s', (_nome, rulesJson) => {
    expect(rowToContract({ ...modern, rulesJson })).toBeNull();
  });
});

describe('regras por categoria', () => {
  const withCategories = { ...modern, categoryRulesJson: '[{"category":"game","when":"always"}]' };

  it('lê e grava de volta', () => {
    const c = rowToContract(withCategories)!;
    expect(c.categoryRules).toEqual([{ category: 'game', when: 'always' }]);
    expect(contractToRow(c).categoryRulesJson).toBe(withCategories.categoryRulesJson);
  });

  it('linha sem a coluna vale como sem regra por categoria', () => {
    expect(rowToContract(modern)!.categoryRules).toBeUndefined();
    expect(contractToRow(rowToContract(modern)!).categoryRulesJson).toBeNull();
  });

  it('JSON inválido é ignorado (falha aberta) sem derrubar o contrato', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const c = rowToContract({ ...modern, categoryRulesJson: '{quebrado' })!;
    expect(c.rules.length).toBe(2);
    expect(c.categoryRules).toBeUndefined();
    warn.mockRestore();
  });
});

describe('contractToRow', () => {
  it('ida e volta preserva o contrato', () => {
    const c = rowToContract(modern)!;
    expect(rowToContract(contractToRow(c))).toEqual(c);
  });

  it('grava as regras na ordem canônica e deixa as colunas antigas vazias', () => {
    const row = contractToRow({
      id: 'x',
      rules: [whats, insta],
      effectiveAt: 1,
      lockedUntil: 2,
      createdAt: 1,
    });
    expect(row.appsJson).toBe('[]');
    expect(row.contentJson).toBe('[]');
    expect(JSON.parse(row.rulesJson!)).toEqual([insta, whats]);
  });
});

describe('rowsToContracts', () => {
  it('ignora a linha corrompida, registra e ordena do mais antigo pro mais novo', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const rows: ContractRow[] = [
      { ...modern, id: 'novo', createdAt: 3000 },
      { ...modern, id: 'ruim', rulesJson: '{' },
      { ...legacy, id: 'velho', createdAt: 100 },
    ];
    expect(rowsToContracts(rows).map((c) => c.id)).toEqual(['velho', 'novo']);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toContain('ruim');
    warn.mockRestore();
  });
});

describe('sameChange e hasAnyRule', () => {
  it('compara sem ligar pra ordem nem pro nome do app', () => {
    expect(
      sameChange({ rules: [insta, whats] }, { rules: [whats, { ...insta, label: 'IG' }] }),
    ).toBe(true);
    expect(sameChange({ rules: [insta] }, { rules: [{ ...insta, when: 'debt' }] })).toBe(false);
    expect(sameChange({ rules: [insta] }, { rules: [insta, whats] })).toBe(false);
  });

  it('contrato vazio não tem regra', () => {
    expect(hasAnyRule({ rules: [] })).toBe(false);
    expect(hasAnyRule({ rules: [whats] })).toBe(true);
  });
});

describe('limites de tempo (ADR 0017 e 0019)', () => {
  const limit = { id: 'cat:game', targets: [{ category: 'game' as const }], dailyMs: 3_600_000 };

  it('ida e volta pela linha do banco', () => {
    const c: Contract = {
      id: 'c9',
      rules: [insta],
      timeLimits: [limit],
      effectiveAt: 1,
      lockedUntil: 2,
      createdAt: 1,
    };
    const row = contractToRow(c);
    expect(row.timeLimitsJson).toBe(JSON.stringify([limit]));
    expect(rowToContract(row)).toEqual(c);
  });

  it('linha gravada no formato antigo (um alvo) é lida com a mesma chave', () => {
    const legacy = JSON.stringify([{ target: { category: 'game' }, dailyMs: 3_600_000 }]);
    const c = rowToContract({ ...modern, timeLimitsJson: legacy });
    expect(c?.timeLimits).toEqual([limit]);
    // Regravar já sai no formato novo.
    expect(contractToRow(c!).timeLimitsJson).toBe(JSON.stringify([limit]));
  });

  it('limite novo com vários alvos e nome faz ida e volta', () => {
    const multi = {
      id: 'lim:k1',
      name: 'Vídeos curtos',
      targets: [
        { packageName: 'com.instagram.android', label: 'Instagram', scope: 'short_video' as const },
        { packageName: 'com.zhiliaoapp.musically', label: 'TikTok', scope: 'app' as const },
      ],
      dailyMs: 1_800_000,
    };
    const c: Contract = {
      id: 'c10',
      rules: [insta],
      timeLimits: [multi],
      effectiveAt: 1,
      lockedUntil: 2,
      createdAt: 1,
    };
    expect(rowToContract(contractToRow(c))).toEqual(c);
  });

  it('linha sem limites (ou com JSON ruim) vira contrato sem o campo', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    expect(rowToContract(modern)?.timeLimits).toBeUndefined();
    expect(rowToContract({ ...modern, timeLimitsJson: '{ruim' })?.timeLimits).toBeUndefined();
    warn.mockRestore();
  });

  it('sameChange compara limites e hasAnyRule conta limite como regra', () => {
    expect(sameChange({ rules: [] }, { rules: [], timeLimits: [limit] })).toBe(false);
    expect(hasAnyRule({ rules: [], timeLimits: [limit] })).toBe(true);
  });
});
