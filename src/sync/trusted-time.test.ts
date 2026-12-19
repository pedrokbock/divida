import {
  ANCHOR_MAX_AGE_MS,
  anchorFromRoundTrip,
  betterAnchor,
  clockSkew,
  isClockTampered,
  trustedNow,
  type TimeAnchor,
} from './trusted-time';

const SERVER = 1_800_000_000_000;

const anchor: TimeAnchor = { serverTime: SERVER, elapsed: 10_000, rttMs: 200, bootId: 'b1' };

describe('anchorFromRoundTrip', () => {
  it('põe a hora do servidor no meio da viagem', () => {
    expect(
      anchorFromRoundTrip({
        sentElapsed: 1000,
        receivedElapsed: 1400,
        serverTime: SERVER,
        bootId: 'b1',
      }),
    ).toEqual({ serverTime: SERVER, elapsed: 1200, rttMs: 400, bootId: 'b1' });
  });

  it('recusa viagem negativa ou longa demais', () => {
    const base = { serverTime: SERVER, bootId: null };
    expect(anchorFromRoundTrip({ ...base, sentElapsed: 10, receivedElapsed: 5 })).toBeNull();
    expect(anchorFromRoundTrip({ ...base, sentElapsed: 0, receivedElapsed: 60_000 })).toBeNull();
    expect(
      anchorFromRoundTrip({ sentElapsed: 0, receivedElapsed: 1, serverTime: NaN, bootId: null }),
    ).toBeNull();
  });
});

describe('trustedNow', () => {
  it('sem âncora usa o aparelho', () => {
    expect(trustedNow(null, { wall: 5, elapsed: 1, bootId: null })).toEqual({
      now: 5,
      source: 'device',
      uncertaintyMs: null,
      anchoredAt: null,
    });
  });

  it('com âncora soma o que o monotônico andou, ignorando o relógio de parede', () => {
    const t = trustedNow(anchor, { wall: 0, elapsed: 70_000, bootId: 'b1' });
    expect(t.source).toBe('server');
    expect(t.now).toBe(SERVER + 60_000);
    expect(t.anchoredAt).toBe(SERVER);
    // 100 ms (meia viagem) + 6 ms de deriva em 60 s.
    expect(t.uncertaintyMs).toBe(106);
  });

  it('cai para o aparelho depois de reiniciar, com monotônico para trás ou âncora velha', () => {
    const wall = 42;
    expect(trustedNow(anchor, { wall, elapsed: 70_000, bootId: 'b2' }).source).toBe('device');
    expect(trustedNow(anchor, { wall, elapsed: 5_000, bootId: null }).source).toBe('device');
    expect(trustedNow(anchor, { wall, elapsed: null, bootId: 'b1' }).source).toBe('device');
    const old = anchor.elapsed + ANCHOR_MAX_AGE_MS + 1;
    expect(trustedNow(anchor, { wall, elapsed: old, bootId: 'b1' }).now).toBe(wall);
  });
});

describe('relógio adulterado', () => {
  it('mede o desvio e acusa acima de 2 min mais a margem', () => {
    const clock = { wall: SERVER + 60_000, elapsed: 10_000, bootId: 'b1' };
    const t = trustedNow(anchor, clock);
    expect(clockSkew(t, clock)).toBe(60_000);
    expect(isClockTampered(t, clock)).toBe(false);

    const ahead = { ...clock, wall: SERVER + 60 * 60 * 1000 };
    expect(isClockTampered(trustedNow(anchor, ahead), ahead)).toBe(true);
  });

  it('sem hora do servidor não acusa nada', () => {
    const clock = { wall: 0, elapsed: null, bootId: null };
    const t = trustedNow(null, clock);
    expect(clockSkew(t, clock)).toBeNull();
    expect(isClockTampered(t, clock)).toBe(false);
  });
});

describe('betterAnchor', () => {
  it('troca por outra de boot diferente ou mais precisa', () => {
    const next = { ...anchor, elapsed: 20_000, rttMs: 50 };
    expect(betterAnchor(null, next)).toBe(next);
    expect(betterAnchor(anchor, { ...next, bootId: 'b2', rttMs: 9000 }).bootId).toBe('b2');
    expect(betterAnchor(anchor, next)).toBe(next);
  });

  it('mantém a atual se a nova veio com viagem bem mais longa', () => {
    expect(betterAnchor(anchor, { ...anchor, elapsed: 20_000, rttMs: 5000 })).toBe(anchor);
  });
});
