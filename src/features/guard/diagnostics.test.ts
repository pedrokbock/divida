// Formatação da tela de diagnóstico: funções puras, sem mocks.
import { TIMELINE_SCHEMA_VERSION, type TimelineEntry } from '@/core/rules-engine';

import {
  describeEntry,
  EVENT_TYPE_LABEL,
  eventTone,
  eventTypeLabel,
  formatDurationMs,
  formatEventTime,
  formatUtcOffset,
  packageLabel,
  contentLabel,
  parseSnapshotText,
  summarizeMeta,
  timelineAt,
} from './diagnostics';

// Datas no fuso local de quem roda o teste: as funções formatam em hora local.
const NOW = new Date(2026, 11, 17, 15, 30, 0).getTime();
const local = (month: number, day: number, h: number, m: number, s = 0, year = 2026) =>
  new Date(year, month, day, h, m, s).getTime();

function entry(at: number, partial: Partial<TimelineEntry> = {}): TimelineEntry {
  return {
    at,
    watchedPackages: [],
    blockedPackages: [],
    blockedContent: [],
    overdue: [],
    ...partial,
  };
}

describe('eventTypeLabel / eventTone', () => {
  it('traduz todos os tipos conhecidos', () => {
    for (const label of Object.values(EVENT_TYPE_LABEL)) expect(label).not.toMatch(/_/);
    expect(eventTypeLabel('blocked_app')).toBe('App bloqueado');
    expect(eventTypeLabel('timeline_missing')).toBe('Snapshot ausente');
  });

  it('tipo desconhecido aparece cru e neutro', () => {
    expect(eventTypeLabel('novo_tipo')).toBe('novo_tipo');
    expect(eventTone('novo_tipo')).toBe('info');
    expect(eventTypeLabel('toString')).toBe('toString');
  });

  it('dá gravidade aos eventos que explicam falha', () => {
    expect(eventTone('permission_missing')).toBe('danger');
    expect(eventTone('service_stopped')).toBe('danger');
    expect(eventTone('blocked_content')).toBe('success');
  });
});

describe('formatEventTime', () => {
  it('hoje, ontem, outro dia e outro ano', () => {
    expect(formatEventTime(local(11, 17, 9, 5, 7), NOW)).toBe('hoje 09:05:07');
    expect(formatEventTime(local(11, 16, 23, 59, 1), NOW)).toBe('ontem 23:59:01');
    expect(formatEventTime(local(11, 12, 8, 0, 0), NOW)).toBe('12/12 08:00:00');
    expect(formatEventTime(local(11, 30, 8, 0, 0, 2025), NOW)).toBe('30/12/2025 08:00:00');
  });

  it('amanhã aparece com a data', () => {
    expect(formatEventTime(local(11, 18, 0, 0, 1), NOW)).toBe('18/12 00:00:01');
  });
});

describe('formatDurationMs', () => {
  it('escolhe a unidade', () => {
    expect(formatDurationMs(350)).toBe('350 ms');
    expect(formatDurationMs(12_400)).toBe('12 s');
    expect(formatDurationMs(4 * 60_000)).toBe('4 min');
    expect(formatDurationMs(125 * 60_000)).toBe('2 h 5 min');
    expect(formatDurationMs(2 * 3_600_000)).toBe('2 h');
    expect(formatDurationMs(76 * 3_600_000)).toBe('3 d 4 h');
    expect(formatDurationMs(-5000)).toBe('-5 s');
  });
});

describe('summarizeMeta', () => {
  it('vazio quando não há meta', () => {
    expect(summarizeMeta(null, NOW)).toBe('');
    expect(summarizeMeta('', NOW)).toBe('');
  });

  it('traduz chaves e formata valores', () => {
    const meta = JSON.stringify({ package: 'com.zhiliaoapp.musically', overdue: 2 });
    expect(summarizeMeta(meta, NOW)).toBe('pacote: com.zhiliaoapp.musically · atrasadas: 2');
  });

  it('booleanos, listas, durações e instantes', () => {
    const meta = JSON.stringify({
      detected: false,
      signals: ['reel_viewer', 'clips'],
      gapMs: 90_000,
      lastHeartbeat: local(11, 17, 15, 0, 0),
      extra: [],
    });
    expect(summarizeMeta(meta, NOW)).toBe(
      'detectou: não · sinais: reel_viewer, clips · intervalo: 1 min · último sinal: hoje 15:00:00 · extra: (nenhum)',
    );
  });

  it('JSON que não é objeto e texto inválido aparecem crus', () => {
    expect(summarizeMeta('42', NOW)).toBe('42');
    expect(summarizeMeta('{quebrado', NOW)).toBe('{quebrado');
  });

  it('corta textos longos, a não ser com maxLength 0', () => {
    const meta = JSON.stringify({ summary: 'x'.repeat(300) });
    const cut = summarizeMeta(meta, NOW, 50);
    expect(cut).toHaveLength(50);
    expect(cut.endsWith('…')).toBe(true);
    expect(summarizeMeta(meta, NOW, 0)).toBe(`tela: ${'x'.repeat(300)}`);
  });
});

describe('packageLabel / contentLabel', () => {
  it('nomeia os alvos conhecidos e deixa o resto cru', () => {
    expect(packageLabel('com.zhiliaoapp.musically')).toBe('TikTok (com.zhiliaoapp.musically)');
    expect(packageLabel('com.kwai.video')).toBe('Kwai (com.kwai.video)');
    expect(packageLabel('com.outro')).toBe('com.outro');
    expect(contentLabel('youtube_shorts')).toBe('Shorts do YouTube');
    expect(contentLabel('outro')).toBe('outro');
  });
});

describe('timelineAt', () => {
  const entries = [entry(NOW - 1000), entry(NOW + 5000), entry(NOW + 60_000)];

  it('pega a última entrada que já começou e a próxima', () => {
    const { current, next } = timelineAt({ entries }, NOW);
    expect(current?.at).toBe(NOW - 1000);
    expect(next?.at).toBe(NOW + 5000);
  });

  it('entrada exatamente em now já vale', () => {
    const { current, next } = timelineAt({ entries }, NOW + 5000);
    expect(current?.at).toBe(NOW + 5000);
    expect(next?.at).toBe(NOW + 60_000);
  });

  it('sem entrada passada ou futura', () => {
    expect(timelineAt({ entries }, NOW - 2000).current).toBeNull();
    expect(timelineAt({ entries }, NOW + 61_000).next).toBeNull();
    expect(timelineAt({ entries: [] }, NOW)).toEqual({ current: null, next: null });
  });
});

describe('describeEntry', () => {
  it('livre sem atrasadas', () => {
    expect(describeEntry(entry(NOW), NOW)).toEqual({
      blocked: false,
      label: 'Livre',
      lines: ['Nenhuma tarefa atrasada.'],
    });
  });

  it('bloqueado lista apps, conteúdo e tarefas', () => {
    const summary = describeEntry(
      entry(NOW, {
        blockedPackages: ['com.zhiliaoapp.musically'],
        blockedContent: ['instagram_reels'],
        overdue: [{ id: 't1', title: 'Pagar boleto', dueAt: local(11, 17, 14, 0, 0) }],
      }),
      NOW,
    );
    expect(summary.blocked).toBe(true);
    expect(summary.label).toBe('Bloqueado');
    expect(summary.lines).toEqual([
      'Apps inteiros: TikTok (com.zhiliaoapp.musically)',
      'Conteúdo: Reels do Instagram',
      'Tarefas atrasadas (1): Pagar boleto (venceu hoje 14:00:00)',
    ]);
  });

  it('avisa quando há atrasada mas nada bloqueado', () => {
    const summary = describeEntry(
      entry(NOW, { overdue: [{ id: 't1', title: 'A', dueAt: NOW - 1 }] }),
      NOW,
    );
    expect(summary.blocked).toBe(false);
    expect(summary.lines[summary.lines.length - 1]).toMatch(/sem contrato ativo/);
  });
});

describe('parseSnapshotText', () => {
  it('aceita snapshot válido', () => {
    const text = JSON.stringify({
      schemaVersion: TIMELINE_SCHEMA_VERSION,
      version: 3,
      generatedAtWall: NOW,
      entries: [entry(NOW)],
    });
    const result = parseSnapshotText(text);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.timeline.version).toBe(3);
  });

  it('recusa JSON quebrado, schema errado e sem entradas', () => {
    expect(parseSnapshotText('{')).toEqual({ ok: false, error: 'JSON inválido' });
    expect(parseSnapshotText('null')).toEqual({ ok: false, error: 'não é um objeto' });
    expect(parseSnapshotText(JSON.stringify({ schemaVersion: 99, entries: [] }))).toEqual({
      ok: false,
      error: `schemaVersion 99 (esperado ${TIMELINE_SCHEMA_VERSION})`,
    });
    expect(parseSnapshotText(JSON.stringify({ schemaVersion: TIMELINE_SCHEMA_VERSION }))).toEqual({
      ok: false,
      error: 'sem lista de entradas',
    });
  });
});

describe('formatUtcOffset', () => {
  it('formata o fuso', () => {
    expect(formatUtcOffset(-180)).toBe('UTC-03:00');
    expect(formatUtcOffset(0)).toBe('UTC+00:00');
    expect(formatUtcOffset(330)).toBe('UTC+05:30');
  });
});
