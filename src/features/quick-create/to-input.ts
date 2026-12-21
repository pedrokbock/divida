// Painel de criação (REDESENHO seção 6): junta o que o leitor achou no texto com o que
// os chips marcaram e monta a entrada de createTask. Puro: `now` e o fuso entram por
// parâmetro. Regra de ouro: o texto vence o chip.
import type {
  NewTaskInput,
  Weekday,
  Priority,
  Project,
  Section,
  UtcOffsetMinutes,
} from '@/core/rules-engine';
import type { QuickAddResult, QuickAddToken } from '@/features/tasks/quick-add-parser';

const MINUTE_MS = 60 * 1000;

/** Data escolhida num chip ou lida do texto. */
export type DateChoice =
  { kind: 'none' } | { kind: 'end_of_day'; day: string } | { kind: 'timed'; dueAt: number };

/** O que os chips marcaram. `date` nulo = padrão "Hoje" (fim do dia de hoje). */
export interface QuickChips {
  date: DateChoice | null;
  projectId: string | null;
  sectionId: string | null;
  labelIds: string[];
  priority: Priority | null;
  /** Prazo final escolhido no chip (instante). */
  deadline: number | null;
  /** Descrição e duração escolhidas no menu "+". */
  description: string | null;
  durationMin: number | null;
}

export const EMPTY_CHIPS: QuickChips = {
  date: null,
  projectId: null,
  sectionId: null,
  labelIds: [],
  priority: null,
  deadline: null,
  description: null,
  durationMin: null,
};

export interface QuickCatalog {
  projects: Pick<Project, 'id' | 'name'>[];
  sections: Pick<Section, 'id' | 'name' | 'projectId'>[];
  labels: { id: string; name: string }[];
}

/** O que vale de fato (texto vence chip), pros chips mostrarem e pra criar. */
export interface QuickResolved {
  title: string;
  /** Nulo = Entrada (padrão). */
  projectId: string | null;
  /** Nome de projeto digitado que não existe (ignorado). */
  missingProject: string | null;
  sectionId: string | null;
  /** Nome de seção digitado que não existe no projeto (ignorado). */
  missingSection: string | null;
  labelIds: string[];
  /** Nomes de etiqueta digitados que ainda não existem (o painel cria). */
  missingLabels: string[];
  priority: Priority | null;
  /** null = Hoje (padrão). */
  date: DateChoice | null;
  /** True quando a data veio do texto. */
  dateFromText: boolean;
  deadline: number | null;
  /** Dias da semana quando o texto diz "toda segunda": vira rotina, não tarefa avulsa. */
  recurrence: Weekday[] | null;
  /** Horário dito no texto ("18h"). */
  time: { hour: number; minute: number } | null;
  description: string | null;
  durationMin: number | null;
}

/** Minúsculas e sem acento, pra comparar nomes. */
export function normName(value: string): string {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** 'AAAA-MM-DD' do dia local `dayOffset` dias à frente de `now`. */
export function isoDayFrom(now: number, offset: UtcOffsetMinutes, dayOffset: number): string {
  const d = new Date(now + offset * MINUTE_MS);
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + dayOffset));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

/** Instante das 23h59 do dia local 'AAAA-MM-DD'. */
export function endOfIsoDay(day: string, offset: UtcOffsetMinutes): number {
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y, m - 1, d, 23, 59) - offset * MINUTE_MS;
}

/** Instante de referência da data (pra mostrar por extenso e pra data planejada). */
export function dateInstant(
  date: DateChoice,
  now: number,
  offset: UtcOffsetMinutes,
): number | null {
  if (date.kind === 'none') return null;
  if (date.kind === 'timed') return date.dueAt;
  return endOfIsoDay(date.day || isoDayFrom(now, offset, 0), offset);
}

export function resolveQuick(
  parsed: QuickAddResult,
  chips: QuickChips,
  catalog: QuickCatalog,
): QuickResolved {
  // Projeto
  let projectId = chips.projectId;
  let missingProject: string | null = null;
  if (parsed.project !== null) {
    const hit = catalog.projects.find((p) => normName(p.name) === normName(parsed.project!));
    if (hit) projectId = hit.id;
    else missingProject = parsed.project;
  }

  // Seção (só vale dentro do projeto efetivo; sem projeto escolhido, a Entrada)
  const effectiveProject = projectId ?? 'inbox';
  let sectionId = chips.sectionId;
  let missingSection: string | null = null;
  if (parsed.section !== null) {
    const hit = catalog.sections.find(
      (s) => s.projectId === effectiveProject && normName(s.name) === normName(parsed.section!),
    );
    if (hit) sectionId = hit.id;
    else missingSection = parsed.section;
  }
  if (sectionId !== null) {
    const ok = catalog.sections.some((s) => s.id === sectionId && s.projectId === effectiveProject);
    if (!ok) sectionId = null;
  }

  // Etiquetas: as do chip mais as do texto
  const labelIds = [...chips.labelIds];
  const missingLabels: string[] = [];
  for (const name of parsed.labels) {
    const hit = catalog.labels.find((l) => normName(l.name) === normName(name));
    if (hit) {
      if (!labelIds.includes(hit.id)) labelIds.push(hit.id);
    } else if (!missingLabels.some((m) => normName(m) === normName(name))) {
      missingLabels.push(name);
    }
  }

  // Data: hora no texto > dia no texto > chip
  let date: DateChoice | null = chips.date;
  let dateFromText = false;
  if (parsed.kind === 'timed' && parsed.dueAt !== null) {
    date = { kind: 'timed', dueAt: parsed.dueAt };
    dateFromText = true;
  } else if (parsed.plannedDate !== null) {
    date = { kind: 'end_of_day', day: parsed.plannedDate };
    dateFromText = true;
  }

  return {
    title: parsed.title.trim(),
    projectId,
    missingProject,
    sectionId,
    missingSection,
    labelIds,
    missingLabels,
    priority: parsed.priority ?? chips.priority,
    date,
    dateFromText,
    deadline: parsed.deadline ?? chips.deadline,
    recurrence: parsed.recurrence,
    time: parsed.time,
    description: chips.description,
    durationMin: chips.durationMin,
  };
}

/**
 * Entrada de createTask. `labelIds` já inclui só as etiquetas que existem; quem cria
 * as de `missingLabels` acrescenta os ids novos antes de enviar.
 *
 * Com prazo `{...}`: o prazo é o `dueAt` e a data (se escolhida) é a data planejada.
 * Sem prazo: a data vale como prazo (ADR 0014).
 */
export function buildQuickInput(
  resolved: QuickResolved,
  now: number,
  offset: UtcOffsetMinutes,
): NewTaskInput {
  const extras: {
    projectId?: string;
    sectionId?: string | null;
    priority?: Priority;
    labelIds?: string[];
    description?: string;
    durationMin?: number;
  } = {};
  if (resolved.projectId !== null) extras.projectId = resolved.projectId;
  if (resolved.sectionId !== null) extras.sectionId = resolved.sectionId;
  if (resolved.priority !== null) extras.priority = resolved.priority;
  if (resolved.labelIds.length > 0) extras.labelIds = resolved.labelIds;
  if (resolved.description !== null) extras.description = resolved.description;
  if (resolved.durationMin !== null) extras.durationMin = resolved.durationMin;
  const base = { title: resolved.title, ...extras };

  if (resolved.deadline !== null) {
    const planned = resolved.date ? dateInstant(resolved.date, now, offset) : null;
    return {
      ...base,
      kind: 'timed',
      dueAt: resolved.deadline,
      ...(planned !== null ? { plannedAt: planned } : {}),
    };
  }
  const date = resolved.date;
  if (date === null) return { ...base, kind: 'end_of_day' };
  if (date.kind === 'none') return { ...base, kind: 'none' };
  if (date.kind === 'timed') return { ...base, kind: 'timed', dueAt: date.dueAt };
  return { ...base, kind: 'end_of_day', day: date.day };
}

export interface HighlightSegment {
  text: string;
  /** Tipo do trecho reconhecido; ausente = texto comum. */
  type?: QuickAddToken['type'];
}

/** Quebra o texto em trechos (comuns e reconhecidos) pra pintar enquanto se digita. */
export function highlightSegments(text: string, tokens: QuickAddToken[]): HighlightSegment[] {
  const out: HighlightSegment[] = [];
  let cursor = 0;
  for (const t of tokens) {
    if (t.start < cursor) continue;
    if (t.start > cursor) out.push({ text: text.slice(cursor, t.start) });
    out.push({ text: text.slice(t.start, t.end), type: t.type });
    cursor = t.end;
  }
  if (cursor < text.length) out.push({ text: text.slice(cursor) });
  return out;
}

/**
 * Colar várias linhas cria uma tarefa por linha. Devolve as linhas com texto (sem
 * espaços nas pontas, sem marcadores de lista "-", "*", "•" ou "1." no começo). Menos de
 * duas linhas = não é colagem: o campo segue como está.
 */
export function splitPastedLines(text: string): string[] {
  if (!/[\r\n]/.test(text)) return [];
  const lines = text
    .split(/\r\n|\r|\n/)
    .map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)]|\[[ xX]?\])\s+/, '').trim())
    .filter((l) => l.length > 0);
  return lines.length >= 2 ? lines : [];
}

/** Rotina que o texto pede ("toda segunda 18h"): título, horário e dias. */
export function buildRoutineDraft(resolved: QuickResolved): {
  title: string;
  kind: 'end_of_day' | 'timed';
  time: { hour: number; minute: number } | null;
  days: Weekday[];
  active: true;
  projectId?: string;
  sectionId?: string | null;
  priority?: Priority;
} | null {
  if (resolved.recurrence === null) return null;
  const draft: NonNullable<ReturnType<typeof buildRoutineDraft>> = {
    title: resolved.title,
    kind: resolved.time ? 'timed' : 'end_of_day',
    time: resolved.time,
    days: resolved.recurrence,
    active: true,
  };
  if (resolved.projectId !== null) {
    draft.projectId = resolved.projectId;
    draft.sectionId = resolved.sectionId;
  }
  if (resolved.priority !== null) draft.priority = resolved.priority;
  return draft;
}
