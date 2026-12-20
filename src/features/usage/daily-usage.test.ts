import { dailyHours, dailyToDayUsage } from './daily-usage';

const app = (pkg: string, label: string, ms: number) => ({
  package: pkg,
  label,
  foregroundMs: ms,
  opens: 1,
});

describe('dailyToDayUsage', () => {
  it('soma, ordena e calcula porcentagem com o nome do Android', () => {
    const r = dailyToDayUsage({
      totalMs: 0,
      msByHour: null,
      apps: [app('a', 'Zap', 1000), app('b', 'Banco', 3000), app('c', 'Vazio', 0)],
    });
    expect(r.totalMs).toBe(4000);
    expect(r.apps.map((x) => x.label)).toEqual(['Banco', 'Zap']);
    expect(r.apps.map((x) => x.percent)).toEqual([75, 25]);
  });

  it('sem nome usa o cadastro do relatório ou o pacote', () => {
    const r = dailyToDayUsage({
      totalMs: 0,
      msByHour: null,
      apps: [app('com.zhiliaoapp.musically', ' ', 2000), app('x.y', '', 1000)],
    });
    expect(r.apps.map((x) => x.label)).toEqual(['TikTok', 'x.y']);
  });
});

describe('dailyHours', () => {
  it('aceita 24 valores e rejeita o resto', () => {
    const ok = Array.from({ length: 24 }, (_, i) => i);
    expect(dailyHours({ totalMs: 0, apps: [], msByHour: ok })).toEqual(ok);
    expect(dailyHours({ totalMs: 0, apps: [], msByHour: [1, 2] })).toBeNull();
    expect(dailyHours({ totalMs: 0, apps: [], msByHour: null })).toBeNull();
  });
});
