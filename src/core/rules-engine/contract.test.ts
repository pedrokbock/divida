import {
  activeContract,
  CONTRACT_LOCK_MS,
  CONTRACT_LOOSEN_WAIT_MS,
  pendingContract,
  planContractChange,
  type Contract,
  type ContractChange,
  type Result,
  legacyRules,
  type AppTarget,
  type ContentTarget,
  type ContractChange as LegacyChange,
} from './index';
import { effectiveHistory } from './contract';

type LegacyTargets = { apps?: AppTarget[]; content?: ContentTarget[] };
/** Pedido de mudança no formato antigo, convertido em regras "com dívida". */
const chg = (apps: AppTarget[], content: ContentTarget[]): LegacyChange => ({
  rules: legacyRules(apps, content),
});

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const t0 = Date.UTC(2026, 11, 17, 13, 0);

const ALL: ContractChange = {
  rules: legacyRules(['tiktok', 'kwai'], ['instagram_reels', 'youtube_shorts']),
};

function contract(overrides: Partial<Contract> & LegacyTargets = {}): Contract {
  const {
    apps = ['tiktok'] as AppTarget[],
    content = ['instagram_reels'] as ContentTarget[],
    ...rest
  } = overrides;
  return {
    id: 'c1',
    rules: legacyRules(apps, content),
    effectiveAt: t0,
    lockedUntil: t0 + CONTRACT_LOCK_MS,
    createdAt: t0,
    ...rest,
  };
}

function value<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(`esperava ok, veio erro: ${result.error}`);
  return result.value;
}

function error<T>(result: Result<T>): string {
  if (result.ok) throw new Error('esperava erro, veio ok');
  return result.error;
}

describe('activeContract', () => {
  it('sem contratos, nenhum vale', () => {
    expect(activeContract([], t0)).toBeNull();
  });

  it('contrato ainda não vale antes do effectiveAt', () => {
    expect(activeContract([contract()], t0 - 1)).toBeNull();
    expect(activeContract([contract()], t0)?.id).toBe('c1');
  });

  it('vale o mais recente com effectiveAt <= agora, em qualquer ordem da lista', () => {
    const c1 = contract();
    const c2 = contract({ id: 'c2', effectiveAt: t0 + DAY, createdAt: t0 + DAY });
    expect(activeContract([c1, c2], t0 + DAY - 1)?.id).toBe('c1');
    expect(activeContract([c2, c1], t0 + DAY)?.id).toBe('c2');
    expect(activeContract([c1, c2], t0 + 30 * DAY)?.id).toBe('c2');
  });

  it('no empate de effectiveAt vence o criado depois', () => {
    const scheduled = contract({ id: 'agendado', effectiveAt: t0 + DAY, createdAt: t0 });
    const later = contract({ id: 'depois', effectiveAt: t0 + DAY, createdAt: t0 + DAY });
    expect(activeContract([later, scheduled], t0 + DAY)?.id).toBe('depois');
    expect(activeContract([scheduled, later], t0 + DAY)?.id).toBe('depois');
  });

  it('agendamento cancelado por um contrato criado depois nunca passa a valer', () => {
    const base = contract({ id: 'base', createdAt: t0 - 30 * DAY, effectiveAt: t0 - 30 * DAY });
    const loosen = contract({ id: 'afrouxa', apps: [], createdAt: t0, effectiveAt: t0 + DAY });
    const harden = contract({
      id: 'endurece',
      apps: ['tiktok', 'kwai'],
      createdAt: t0 + HOUR,
      effectiveAt: t0 + HOUR,
    });
    const all = [base, loosen, harden];
    expect(activeContract(all, t0 + HOUR)?.id).toBe('endurece');
    expect(activeContract(all, t0 + 2 * DAY)?.id).toBe('endurece');
    expect(effectiveHistory(all).map((c) => c.id)).toEqual(['base', 'endurece']);
  });

  it('com createdAt igual, o desempate é a posição na lista', () => {
    const a = contract({ id: 'a', createdAt: t0, effectiveAt: t0 + DAY });
    const b = contract({ id: 'b', createdAt: t0, effectiveAt: t0 });
    expect(effectiveHistory([a, b]).map((c) => c.id)).toEqual(['b']);
    expect(effectiveHistory([b, a]).map((c) => c.id)).toEqual(['b', 'a']);
  });
});

describe('pendingContract', () => {
  it('mostra o afrouxamento agendado e some quando passa a valer', () => {
    const base = contract();
    const loosen = contract({
      id: 'c2',
      apps: [],
      createdAt: t0 + DAY,
      effectiveAt: t0 + 22 * DAY,
    });
    expect(pendingContract([base], t0 + DAY)).toBeNull();
    expect(pendingContract([base, loosen], t0 + DAY)?.id).toBe('c2');
    expect(pendingContract([base, loosen], t0 + 22 * DAY)).toBeNull();
  });

  it('com dois agendados válidos, mostra o criado por último', () => {
    // Situação que planContractChange não gera (createdAt no futuro), mas a
    // função não pode quebrar com dados assim.
    const a = contract({ id: 'a', createdAt: t0 + DAY, effectiveAt: t0 + 2 * DAY });
    const b = contract({ id: 'b', createdAt: t0 + 3 * DAY, effectiveAt: t0 + 4 * DAY });
    expect(pendingContract([b, a], t0)?.id).toBe('b');
    expect(pendingContract([a, b], t0)?.id).toBe('b');
  });
});

describe('planContractChange: primeiro contrato', () => {
  it('sem contrato ativo vale na hora e trava 21 dias', () => {
    const c = value(planContractChange([], ALL, 'novo', t0));
    expect(c).toEqual({
      id: 'novo',
      ...ALL,
      effectiveAt: t0,
      lockedUntil: t0 + 21 * DAY,
      createdAt: t0,
    });
  });

  it('contrato com nada bloqueado é permitido', () => {
    const c = value(planContractChange([], chg([], []), 'vazio', t0));
    expect(c.rules).toEqual([]);
  });

  it('põe as regras na ordem canônica (por pacote)', () => {
    const c = value(
      planContractChange(
        [],
        chg(['kwai', 'tiktok'], ['youtube_shorts', 'instagram_reels']),
        'x',
        t0,
      ),
    );
    expect(c.rules.map((r) => r.packageName)).toEqual([
      'com.google.android.youtube',
      'com.instagram.android',
      'com.kwai.video',
      'com.zhiliaoapp.musically',
    ]);
  });

  it('recusa app repetido, app protegido e "só vídeo curto" em app sem detector', () => {
    const rule = {
      packageName: 'com.whatsapp',
      label: 'WhatsApp',
      scope: 'app',
      when: 'debt',
    } as const;
    expect(error(planContractChange([], { rules: [rule, rule] }, 'x', t0))).toBe(
      'WhatsApp aparece duas vezes.',
    );
    const settings = { ...rule, packageName: 'com.android.settings', label: 'Configurações' };
    expect(error(planContractChange([], { rules: [settings] }, 'x', t0))).toBe(
      'Configurações não pode ser bloqueado.',
    );
    const short = { ...rule, scope: 'short_video' } as const;
    expect(error(planContractChange([], { rules: [short] }, 'x', t0))).toBe(
      'WhatsApp só pode ser bloqueado inteiro.',
    );
  });

  it('contrato só agendado (sem nenhum valendo) é tratado como sem contrato', () => {
    const future = contract({ effectiveAt: t0 + DAY, createdAt: t0 - HOUR });
    const c = value(planContractChange([future], ALL, 'x', t0));
    expect(c.effectiveAt).toBe(t0);
  });
});

describe('planContractChange: endurecer', () => {
  const base = contract();

  it('vale na hora e renova a trava de 21 dias', () => {
    const now = t0 + 5 * DAY;
    const c = value(
      planContractChange([base], chg(['tiktok', 'kwai'], ['instagram_reels']), 'c2', now),
    );
    expect(c.effectiveAt).toBe(now);
    expect(c.lockedUntil).toBe(now + CONTRACT_LOCK_MS);
    expect(activeContract([base, c], now)?.id).toBe('c2');
  });

  it('pode endurecer durante a trava, inclusive no primeiro instante', () => {
    const c = value(planContractChange([base], ALL, 'c2', t0));
    expect(c.effectiveAt).toBe(t0);
  });

  it('nunca encurta a trava atual', () => {
    const longLock = contract({ lockedUntil: t0 + 100 * DAY });
    const c = value(planContractChange([longLock], ALL, 'c2', t0 + DAY));
    expect(c.lockedUntil).toBe(t0 + 100 * DAY);
  });

  it('mudança idêntica ao contrato ativo é recusada', () => {
    const same = chg(['tiktok'], ['instagram_reels']) satisfies ContractChange;
    expect(error(planContractChange([base], same, 'c2', t0 + DAY))).toBe(
      'O contrato já está assim. Nada mudou.',
    );
    // Mesma coisa com repetidos e em outra ordem.
    const shuffled = {
      rules: legacyRules(['tiktok', 'tiktok'], ['instagram_reels']),
    } satisfies ContractChange;
    expect(planContractChange([base], shuffled, 'c2', t0 + DAY).ok).toBe(false);
  });
});

describe('planContractChange: afrouxar', () => {
  const base = contract({ ...ALL });

  it('durante a trava, vale só quando a trava acaba', () => {
    const now = t0 + 5 * DAY;
    const c = value(
      planContractChange([base], chg(['tiktok'], ['instagram_reels', 'youtube_shorts']), 'c2', now),
    );
    expect(c.effectiveAt).toBe(base.lockedUntil);
    expect(c.lockedUntil).toBe(base.lockedUntil + CONTRACT_LOCK_MS);
    expect(activeContract([base, c], base.lockedUntil - 1)?.id).toBe('c1');
    expect(activeContract([base, c], base.lockedUntil)?.id).toBe('c2');
  });

  it('perto do fim da trava, a espera de 24h manda', () => {
    const now = base.lockedUntil - HOUR;
    const c = value(planContractChange([base], chg([], []), 'c2', now));
    expect(c.effectiveAt).toBe(now + CONTRACT_LOOSEN_WAIT_MS);
  });

  it('depois da trava, vale 24h depois do pedido', () => {
    const now = base.lockedUntil + 3 * DAY;
    const c = value(planContractChange([base], chg(['kwai'], []), 'c2', now));
    expect(c.effectiveAt).toBe(now + 24 * HOUR);
    expect(c.lockedUntil).toBe(now + 24 * HOUR + 21 * DAY);
    expect(activeContract([base, c], now + 24 * HOUR - 1)?.id).toBe('c1');
    expect(activeContract([base, c], now + 24 * HOUR)?.id).toBe('c2');
  });

  it('trocar um alvo por outro conta como afrouxar (removeu algo)', () => {
    const small = contract();
    const now = small.lockedUntil + DAY;
    const c = value(
      planContractChange([small], chg(['kwai'], ['instagram_reels', 'youtube_shorts']), 'c2', now),
    );
    expect(c.effectiveAt).toBe(now + CONTRACT_LOOSEN_WAIT_MS);
  });

  it('um novo pedido de afrouxar substitui o agendado e a espera recomeça', () => {
    const now = base.lockedUntil + DAY;
    const first = value(planContractChange([base], chg(['tiktok'], []), 'c2', now));
    const later = now + 10 * HOUR;
    const second = value(planContractChange([base, first], chg([], []), 'c3', later));
    expect(second.effectiveAt).toBe(later + CONTRACT_LOOSEN_WAIT_MS);
    const all = [base, first, second];
    expect(pendingContract(all, later)?.id).toBe('c3');
    // O primeiro pedido nunca chega a valer.
    expect(activeContract(all, first.effectiveAt)?.id).toBe('c1');
    expect(activeContract(all, second.effectiveAt)?.id).toBe('c3');
  });

  it('repetir o afrouxamento já agendado é recusado', () => {
    const now = base.lockedUntil + DAY;
    const change: ContractChange = chg(['tiktok'], []);
    const first = value(planContractChange([base], change, 'c2', now));
    expect(error(planContractChange([base, first], change, 'c3', now + HOUR))).toBe(
      'Esse afrouxamento já está agendado.',
    );
  });

  it('endurecer com afrouxamento agendado vale na hora e cancela o agendamento', () => {
    const small = contract();
    const now = small.lockedUntil + DAY;
    const loosen = value(planContractChange([small], chg([], []), 'c2', now));
    const later = now + HOUR;
    const harden = value(
      planContractChange(
        [small, loosen],
        chg(['tiktok', 'kwai'], ['instagram_reels']),
        'c3',
        later,
      ),
    );
    expect(harden.effectiveAt).toBe(later);
    const all = [small, loosen, harden];
    expect(pendingContract(all, later)).toBeNull();
    expect(activeContract(all, loosen.effectiveAt + DAY)?.id).toBe('c3');
  });

  it('pedir o contrato atual com afrouxamento agendado só cancela o agendamento', () => {
    const now = base.lockedUntil + DAY;
    const loosen = value(planContractChange([base], chg([], []), 'c2', now));
    const later = now + HOUR;
    const cancel = value(planContractChange([base, loosen], ALL, 'c3', later));
    expect(cancel.effectiveAt).toBe(later);
    expect(cancel.lockedUntil).toBe(base.lockedUntil); // não renova a trava
    const all = [base, loosen, cancel];
    expect(pendingContract(all, later)).toBeNull();
    expect(activeContract(all, loosen.effectiveAt)?.id).toBe('c3');
  });
});
