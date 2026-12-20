// Controle de uso separado do contrato (ADR 0011).
import {
  compileTimeline,
  loosensUsageRules,
  mergeUsageRules,
  normalizeUsageRules,
  type AppRule,
  type Contract,
  type Task,
  type UsageRule,
  TASK_DEFAULTS,
} from './index';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const now = Date.UTC(2026, 11, 19, 15, 0);

const TIKTOK = 'com.zhiliaoapp.musically';
const INSTA = 'com.instagram.android';
const WHATS = 'com.whatsapp';

const usage = (packageName: string, scope: UsageRule['scope']): UsageRule => ({
  packageName,
  label: packageName,
  scope,
});

const debtRule = (packageName: string, scope: AppRule['scope']): AppRule => ({
  packageName,
  label: packageName,
  scope,
  when: 'debt',
});

function contract(rules: AppRule[]): Contract {
  return {
    id: 'c1',
    rules,
    effectiveAt: now - DAY,
    lockedUntil: now + 20 * DAY,
    createdAt: now - DAY,
  };
}

function overdueTask(): Task {
  return {
    ...TASK_DEFAULTS,
    id: 't1',
    title: 'Pagar a conta',
    kind: 'timed',
    dueAt: now - HOUR,
    status: 'open',
    doneAt: null,
    archivedAt: null,
    archiveReason: null,
    reschedules: 0,
    createdAt: now - 3 * HOUR,
  };
}

describe('normalizeUsageRules', () => {
  it('ordena por pacote e recusa app protegido', () => {
    const ok = normalizeUsageRules([usage(WHATS, 'app'), usage(INSTA, 'short_video')]);
    expect(ok.ok && ok.value.map((r) => r.packageName)).toEqual([INSTA, WHATS]);
    expect(normalizeUsageRules([usage('com.android.settings', 'app')]).ok).toBe(false);
  });

  it('vídeo curto só no Instagram e no YouTube', () => {
    expect(normalizeUsageRules([usage(WHATS, 'short_video')]).ok).toBe(false);
  });

  it('não grava o campo "when"', () => {
    const r = normalizeUsageRules([usage(INSTA, 'short_video')]);
    expect(r.ok && r.value[0]).toEqual(usage(INSTA, 'short_video'));
  });
});

describe('loosensUsageRules', () => {
  it('tirar app ou trocar app inteiro por vídeo curto afrouxa', () => {
    expect(loosensUsageRules([usage(INSTA, 'app')], [])).toBe(true);
    expect(loosensUsageRules([usage(INSTA, 'app')], [usage(INSTA, 'short_video')])).toBe(true);
  });

  it('pôr app ou trocar pra app inteiro não afrouxa', () => {
    expect(loosensUsageRules([], [usage(TIKTOK, 'app')])).toBe(false);
    expect(loosensUsageRules([usage(INSTA, 'short_video')], [usage(INSTA, 'app')])).toBe(false);
  });
});

describe('mergeUsageRules', () => {
  it('regra do Controle vira "sempre"; no mesmo app fica o mais rígido', () => {
    const merged = mergeUsageRules(
      [debtRule(INSTA, 'app'), debtRule(TIKTOK, 'app')],
      [usage(INSTA, 'short_video'), usage(WHATS, 'app')],
    );
    expect(merged).toEqual([
      { packageName: INSTA, label: INSTA, scope: 'app', when: 'always' },
      { packageName: WHATS, label: WHATS, scope: 'app', when: 'always' },
      { packageName: TIKTOK, label: TIKTOK, scope: 'app', when: 'debt' },
    ]);
  });
});

describe('compileTimeline com Controle de uso', () => {
  it('bloqueia sem contrato e sem tarefa', () => {
    const t = compileTimeline(
      [],
      [],
      now,
      1,
      [],
      [usage(INSTA, 'short_video'), usage(WHATS, 'app')],
    );
    expect(t.entries).toHaveLength(1);
    expect(t.entries[0].blockedContent).toEqual(['instagram_reels']);
    expect(t.entries[0].blockedPackages).toEqual([WHATS]);
  });

  it('soma com a lista da dívida quando há tarefa atrasada', () => {
    const t = compileTimeline(
      [overdueTask()],
      [contract([debtRule(TIKTOK, 'app')])],
      now,
      1,
      [],
      [usage(INSTA, 'short_video')],
    );
    expect(t.entries[0].blockedPackages).toEqual([TIKTOK]);
    expect(t.entries[0].blockedContent).toEqual(['instagram_reels']);
  });

  it('sem dívida, só o Controle bloqueia', () => {
    const t = compileTimeline(
      [],
      [contract([debtRule(TIKTOK, 'app')])],
      now,
      1,
      [],
      [usage(INSTA, 'short_video')],
    );
    expect(t.entries[0].blockedPackages).toEqual([]);
    expect(t.entries[0].blockedContent).toEqual(['instagram_reels']);
    // TikTok continua vigiado pela tela de atrito.
    expect(t.entries[0].watchedPackages).toEqual([TIKTOK]);
  });
});
