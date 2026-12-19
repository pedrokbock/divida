// Formatação da tela de diagnóstico do bloqueio (src/app/diagnostico.tsx).
// Funções puras: nada de módulo nativo, banco ou arquivo aqui; quem chama passa
// os dados e o `now`. Objetivo: entender sem logcat por que algo não bloqueou.
import { differenceInCalendarDays, format } from 'date-fns';
import type { NativeGuardEvent, PermissionKind } from 'focus-guard';

import {
  APP_TARGET_PACKAGES,
  TIMELINE_SCHEMA_VERSION,
  type AppTarget,
  type ContentTarget,
  type Timeline,
  type TimelineEntry,
} from '@/core/rules-engine';

// ---------- Eventos nativos ----------

export type GuardEventType = NativeGuardEvent['type'];

export const EVENT_TYPE_LABEL: Record<GuardEventType, string> = {
  service_started: 'Serviço iniciado',
  service_stopped: 'Serviço parou',
  service_restarted_boot: 'Serviço religado após reiniciar',
  permission_missing: 'Permissão faltando',
  timeline_missing: 'Snapshot ausente',
  timeline_invalid: 'Snapshot inválido',
  timeline_loaded: 'Snapshot carregado',
  blocked_app: 'App bloqueado',
  blocked_content: 'Conteúdo bloqueado',
  time_changed: 'Hora ou fuso mudou',
  accessibility_seen: 'Acessibilidade viu a tela',
  accessibility_connected: 'Acessibilidade ligada',
  accessibility_disconnected: 'Acessibilidade desligada',
  accessibility_error: 'Erro na acessibilidade',
  guard_off: 'Bloqueio desligado',
  guard_on: 'Bloqueio religado',
  friction_shown: 'Atrito mostrado',
  friction_continued: 'Seguiu pelo atrito',
  friction_back: 'Desistiu no atrito',
  accessibility_stats: 'Contadores da acessibilidade',
  accessibility_capture_saved: 'Captura de tela salva',
};

/** Gravidade do evento, pra colorir a lista. */
export type EventTone = 'danger' | 'warning' | 'success' | 'info';

const EVENT_TONE: Record<GuardEventType, EventTone> = {
  service_started: 'success',
  service_stopped: 'danger',
  service_restarted_boot: 'info',
  permission_missing: 'danger',
  timeline_missing: 'warning',
  timeline_invalid: 'danger',
  timeline_loaded: 'info',
  blocked_app: 'success',
  blocked_content: 'success',
  time_changed: 'warning',
  accessibility_seen: 'info',
  accessibility_connected: 'success',
  accessibility_disconnected: 'danger',
  accessibility_error: 'danger',
  guard_off: 'danger',
  guard_on: 'success',
  friction_shown: 'info',
  friction_continued: 'warning',
  friction_back: 'success',
  accessibility_stats: 'info',
  accessibility_capture_saved: 'info',
};

function isKnownType(type: string): type is GuardEventType {
  return Object.prototype.hasOwnProperty.call(EVENT_TYPE_LABEL, type);
}

/** Tipo traduzido; tipo desconhecido (Kotlin mais novo que o JS) aparece cru. */
export function eventTypeLabel(type: string): string {
  return isKnownType(type) ? EVENT_TYPE_LABEL[type] : type;
}

export function eventTone(type: string): EventTone {
  return isKnownType(type) ? EVENT_TONE[type] : 'info';
}

/** "hoje 14:05:32", "ontem 23:59:01", "12/12 08:00:00" (com ano se for outro). */
export function formatEventTime(at: number, now: number): string {
  const time = format(at, 'HH:mm:ss');
  const diff = differenceInCalendarDays(at, now);
  if (diff === 0) return `hoje ${time}`;
  if (diff === -1) return `ontem ${time}`;
  const sameYear = new Date(at).getFullYear() === new Date(now).getFullYear();
  return `${format(at, sameYear ? 'dd/MM' : 'dd/MM/yyyy')} ${time}`;
}

const META_KEY_LABEL: Record<string, string> = {
  package: 'pacote',
  permission: 'permissão',
  reason: 'motivo',
  error: 'erro',
  source: 'origem',
  while: 'durante',
  overdue: 'atrasadas',
  target: 'alvo',
  signals: 'sinais',
  detected: 'detectou',
  targetBlocked: 'alvo bloqueado',
  nodes: 'nós',
  summary: 'tela',
  version: 'versão',
  entries: 'entradas',
  recovered: 'recuperado',
  lastHeartbeat: 'último sinal',
  gapMs: 'intervalo',
  kind: 'tipo',
  wall: 'relógio',
  elapsed: 'desde o boot',
  timezone: 'fuso',
  message: 'mensagem',
  sdk: 'API',
  cause: 'causa',
  since: 'desde',
  from: 'início efetivo',
  offMs: 'desligado por',
  screenOnMs: 'tela ligada',
  rebooted: 'reiniciou',
};

/** Chaves cujo valor é um instante em epoch ms. */
const META_TIME_KEYS = new Set(['lastHeartbeat', 'wall', 'since', 'from']);
/** Chaves cujo valor é uma duração em ms. */
const META_DURATION_KEYS = new Set(['gapMs', 'elapsed', 'offMs', 'screenOnMs']);

/** "350 ms", "12 s", "4 min", "2 h 5 min", "3 d 4 h". */
export function formatDurationMs(ms: number): string {
  if (!Number.isFinite(ms)) return String(ms);
  const sign = ms < 0 ? '-' : '';
  const abs = Math.abs(ms);
  if (abs < 1000) return `${sign}${Math.round(abs)} ms`;
  const s = Math.floor(abs / 1000);
  if (s < 60) return `${sign}${s} s`;
  const min = Math.floor(s / 60);
  if (min < 60) return `${sign}${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${sign}${h} h${min % 60 ? ` ${min % 60} min` : ''}`;
  const d = Math.floor(h / 24);
  return `${sign}${d} d${h % 24 ? ` ${h % 24} h` : ''}`;
}

function formatMetaValue(key: string, value: unknown, now: number): string {
  if (typeof value === 'boolean') return value ? 'sim' : 'não';
  if (typeof value === 'number') {
    if (META_TIME_KEYS.has(key)) return formatEventTime(value, now);
    if (META_DURATION_KEYS.has(key)) return formatDurationMs(value);
    return String(value);
  }
  if (typeof value === 'string') return value === '' ? '(vazio)' : value;
  if (value === null || value === undefined) return '-';
  if (Array.isArray(value)) {
    return value.length === 0
      ? '(nenhum)'
      : value.map((v) => formatMetaValue('', v, now)).join(', ');
  }
  return JSON.stringify(value);
}

/**
 * Meta do evento em uma linha: "pacote: com.x · atrasadas: 2". JSON que não é
 * objeto aparece cru. `maxLength` corta com reticências (0 = sem corte).
 */
export function summarizeMeta(meta: string | null, now: number, maxLength = 140): string {
  if (!meta) return '';
  let text: string;
  try {
    const parsed: unknown = JSON.parse(meta);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      text = Object.entries(parsed as Record<string, unknown>)
        .map(([key, value]) => `${META_KEY_LABEL[key] ?? key}: ${formatMetaValue(key, value, now)}`)
        .join(' · ');
    } else {
      text = meta;
    }
  } catch {
    text = meta;
  }
  if (maxLength > 0 && text.length > maxLength) return `${text.slice(0, maxLength - 1)}…`;
  return text;
}

// ---------- Permissões ----------

export const PERMISSION_LABEL: Record<PermissionKind, string> = {
  usageAccess: 'Acesso ao uso',
  overlay: 'Sobrepor a outros apps',
  batteryOptimization: 'Bateria sem otimização',
  notifications: 'Notificações',
  accessibility: 'Acessibilidade',
};

// ---------- Timeline ----------

const PACKAGE_LABEL: Record<string, string> = Object.fromEntries(
  (Object.entries(APP_TARGET_PACKAGES) as [AppTarget, string][]).map(([app, pkg]) => [
    pkg,
    app === 'tiktok' ? 'TikTok' : 'Kwai',
  ]),
);

export const CONTENT_LABEL: Record<ContentTarget, string> = {
  instagram_reels: 'Reels do Instagram',
  youtube_shorts: 'Shorts do YouTube',
};

/** "TikTok (com.zhiliaoapp.musically)"; pacote desconhecido aparece cru. */
export function packageLabel(pkg: string): string {
  const name = PACKAGE_LABEL[pkg];
  return name ? `${name} (${pkg})` : pkg;
}

export function contentLabel(content: string): string {
  return (CONTENT_LABEL as Record<string, string>)[content] ?? content;
}

/** Entrada que vale em `now` e a próxima mudança (se houver). */
export function timelineAt(
  timeline: Pick<Timeline, 'entries'>,
  now: number,
): { current: TimelineEntry | null; next: TimelineEntry | null } {
  let current: TimelineEntry | null = null;
  let next: TimelineEntry | null = null;
  for (const entry of timeline.entries) {
    if (entry.at <= now) current = entry;
    else if (next === null || entry.at < next.at) next = entry;
  }
  return { current, next };
}

export interface EntrySummary {
  blocked: boolean;
  /** "Bloqueado" ou "Livre". */
  label: string;
  /** Linhas prontas: o que está bloqueado e por quê. */
  lines: string[];
}

export function describeEntry(entry: TimelineEntry, now: number): EntrySummary {
  const blocked = entry.blockedPackages.length > 0 || entry.blockedContent.length > 0;
  const lines: string[] = [];
  if (entry.blockedPackages.length > 0) {
    lines.push(`Apps inteiros: ${entry.blockedPackages.map(packageLabel).join(', ')}`);
  }
  if (entry.blockedContent.length > 0) {
    lines.push(`Conteúdo: ${entry.blockedContent.map(contentLabel).join(', ')}`);
  }
  if (entry.overdue.length > 0) {
    lines.push(
      `Tarefas atrasadas (${entry.overdue.length}): ${entry.overdue
        .map((t) => `${t.title} (venceu ${formatEventTime(t.dueAt, now)})`)
        .join('; ')}`,
    );
    if (!blocked) lines.push('Há tarefa atrasada mas nada bloqueado: sem contrato ativo?');
  } else {
    lines.push('Nenhuma tarefa atrasada.');
  }
  return { blocked, label: blocked ? 'Bloqueado' : 'Livre', lines };
}

export type SnapshotParse = { ok: true; timeline: Timeline } | { ok: false; error: string };

/**
 * Lê o texto do snapshot com a mesma régua mínima do Kotlin (schemaVersion e
 * lista de entradas). Não valida cada campo: é só pra mostrar na tela.
 */
export function parseSnapshotText(text: string): SnapshotParse {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: 'JSON inválido' };
  }
  if (!parsed || typeof parsed !== 'object') return { ok: false, error: 'não é um objeto' };
  const obj = parsed as Partial<Timeline>;
  if (obj.schemaVersion !== TIMELINE_SCHEMA_VERSION) {
    return {
      ok: false,
      error: `schemaVersion ${String(obj.schemaVersion)} (esperado ${TIMELINE_SCHEMA_VERSION})`,
    };
  }
  if (!Array.isArray(obj.entries)) return { ok: false, error: 'sem lista de entradas' };
  return { ok: true, timeline: obj as Timeline };
}

/** "UTC-03:00". */
export function formatUtcOffset(minutes: number): string {
  const sign = minutes < 0 ? '-' : '+';
  const abs = Math.abs(minutes);
  const h = String(Math.floor(abs / 60)).padStart(2, '0');
  const m = String(abs % 60).padStart(2, '0');
  return `UTC${sign}${h}:${m}`;
}
