// Leitor do padrão de criação rápida (REDESENHO seção 6). Função pura: recebe o texto
// digitado e devolve título, data/hora, projeto, seção, etiquetas, prioridade e prazo,
// mais as posições de cada trecho reconhecido (pra destacar enquanto se digita).
// Padrão: `academia amanhã 18h #Saúde /Treino @rotina p1 {sexta 20h}`.
// Data e hora soltas vêm do mesmo leitor da voz (parseDictation). Sem Date.now():
// `now` e o fuso entram por parâmetro.
import type { TaskKind, UtcOffsetMinutes } from '@/core/rules-engine';
import { parseDictation } from '@/features/voice/parse';

const MINUTE_MS = 60 * 1000;

export type QuickAddTokenType = 'date' | 'project' | 'section' | 'label' | 'priority' | 'deadline';

export interface QuickAddToken {
  type: QuickAddTokenType;
  /** Posição inicial no texto original (inclusive). */
  start: number;
  /** Posição final no texto original (exclusive). */
  end: number;
  /** Trecho exato: `text.slice(start, end)`. */
  text: string;
}

/** Nomes que já existem, pra casar o que foi digitado sem diferenciar caixa nem acento. */
export interface QuickAddKnown {
  projects: string[];
  sections: string[];
  labels: string[];
}

export interface QuickAddResult {
  /** Texto sem os tokens, com espaços normalizados (vazio se só havia tokens). */
  title: string;
  /** 'timed' só quando o texto deu um horário (ou dia futuro); senão 'end_of_day'. */
  kind: TaskKind;
  /** Instante do vencimento, só para kind 'timed'. */
  dueAt: number | null;
  /** Dia local dito ('AAAA-MM-DD'), se o texto disse o dia ("amanhã", "sexta"). */
  plannedDate: string | null;
  /** Nome do projeto: o nome existente se casou com `known`, senão o digitado. */
  project: string | null;
  section: string | null;
  /** Sem repetidas (ignora caixa e acento), na ordem do texto. */
  labels: string[];
  priority: 1 | 2 | 3 | 4 | null;
  /** Prazo final vindo de `{...}` (instante); 23h59 se só disse o dia. */
  deadline: number | null;
  /** Em ordem de posição, sem sobreposição. */
  tokens: QuickAddToken[];
}

const NAME = '[\\p{L}\\p{N}_-]+';
const MARK_RE = new RegExp(`^([#@/])(${NAME})$`, 'u');
const QUOTED_PROJECT_RE = /^#"([^"\n]+)"/;
const PRIORITY_RE = /^p([1-4])$/i;
const BRACE_RE = /(^|\s)(\{([^{}]*)\})/g;
// Pontuação que pode colar no fim do token ("#Saúde,", "p1.").
const TRAILING_PUNCT_RE = /[.,;:!?)\]]+$/;

/** Minúsculas e sem acento, pra comparar nomes. */
function norm(value: string): string {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

function canonical(name: string, known: string[] | undefined): string {
  if (!known) return name;
  const key = norm(name);
  return known.find((k) => norm(k) === key) ?? name;
}

function localParts(instant: number, offset: UtcOffsetMinutes) {
  const d = new Date(instant + offset * MINUTE_MS);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth(), day: d.getUTCDate() };
}

/** 23h59 do dia local `dayOffset` dias à frente de `now`. */
function endOfLocalDay(now: number, offset: UtcOffsetMinutes, dayOffset: number): number {
  const { year, month, day } = localParts(now, offset);
  return Date.UTC(year, month, day + dayOffset, 23, 59) - offset * MINUTE_MS;
}

function isoDay(now: number, offset: UtcOffsetMinutes, dayOffset: number): string {
  const d = new Date(endOfLocalDay(now, offset, dayOffset) + offset * MINUTE_MS);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`;
}

function blank(text: string, start: number, end: number): string {
  return text.slice(0, start) + ' '.repeat(end - start) + text.slice(end);
}

/** Lê o prazo dentro das chaves; null se o texto não for data/hora. */
function parseDeadline(content: string, now: number, offset: UtcOffsetMinutes): number | null {
  const hints = parseDictation(content, now, offset);
  if (hints.dueAt !== null) return hints.dueAt;
  if (hints.kind === 'end_of_day') return endOfLocalDay(now, offset, hints.dayOffset ?? 0);
  return null;
}

function isWordChar(ch: string | undefined): boolean {
  return ch !== undefined && /[a-z0-9à-ÿ]/i.test(ch);
}

export function parseQuickAdd(
  text: string,
  now: number,
  offset: UtcOffsetMinutes,
  known?: QuickAddKnown,
): QuickAddResult {
  const tokens: QuickAddToken[] = [];
  const push = (type: QuickAddTokenType, start: number, end: number) =>
    tokens.push({ type, start, end, text: text.slice(start, end) });

  let masked = text;
  let project: string | null = null;
  let section: string | null = null;
  let priority: 1 | 2 | 3 | 4 | null = null;
  let deadline: number | null = null;
  const labels: string[] = [];
  const seenLabels = new Set<string>();

  // 1) Prazo `{...}`: o primeiro que for data/hora vale; os outros ficam no título.
  BRACE_RE.lastIndex = 0;
  let b: RegExpExecArray | null;
  while ((b = BRACE_RE.exec(text)) !== null) {
    const start = b.index + b[1].length;
    const end = start + b[2].length;
    const value = parseDeadline(b[3], now, offset);
    if (value === null) continue;
    deadline = value;
    push('deadline', start, end);
    masked = blank(masked, start, end);
    break;
  }

  // 2) Palavras com marca: #projeto, /seção, @etiqueta, p1 a p4.
  const wordRe = /\S+/g;
  let w: RegExpExecArray | null;
  while ((w = wordRe.exec(masked)) !== null) {
    const start = w.index;
    const quoted = QUOTED_PROJECT_RE.exec(masked.slice(start));
    if (quoted && project === null) {
      project = canonical(quoted[1].trim(), known?.projects);
      push('project', start, start + quoted[0].length);
      wordRe.lastIndex = start + quoted[0].length;
      continue;
    }
    const raw = w[0];
    const core = raw.replace(TRAILING_PUNCT_RE, '');
    const end = start + core.length;

    const pr = PRIORITY_RE.exec(core);
    if (pr) {
      if (priority === null) {
        priority = Number(pr[1]) as 1 | 2 | 3 | 4;
        push('priority', start, end);
      }
      continue;
    }
    const mark = MARK_RE.exec(core);
    if (!mark) continue;
    const name = mark[2].replace(/^[-_]+|[-_]+$/g, '');
    if (!name) continue;
    if (mark[1] === '#') {
      if (project === null) {
        project = canonical(name, known?.projects);
        push('project', start, end);
      }
    } else if (mark[1] === '/') {
      if (section === null) {
        section = canonical(name, known?.sections);
        push('section', start, end);
      }
    } else {
      const label = canonical(name, known?.labels);
      push('label', start, end);
      if (!seenLabels.has(norm(label))) {
        seenLabels.add(norm(label));
        labels.push(label);
      }
    }
  }

  // 3) Data e hora soltas: o mesmo leitor da voz, sobre o texto sem os tokens acima.
  for (const t of tokens) masked = blank(masked, t.start, t.end);
  const hints = parseDictation(masked, now, offset);
  let cursor = 0;
  for (const raw of hints.matches) {
    // O leitor da voz pode deixar espaço no fim do trecho (ex.: "18h ").
    const match = raw.trim();
    if (!match) continue;
    let at = masked.indexOf(match, cursor);
    // Só vale onde começa palavra (o leitor exige fronteira antes do trecho).
    while (at > 0 && isWordChar(masked[at - 1]) && isWordChar(match[0])) {
      at = masked.indexOf(match, at + 1);
    }
    if (at < 0) continue;
    push('date', at, at + match.length);
    cursor = at + match.length;
  }

  tokens.sort((a, b2) => a.start - b2.start);

  let title = text;
  for (const t of [...tokens].reverse()) title = blank(title, t.start, t.end);
  title = title
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;!?])/g, '$1')
    .replace(/^[,.;\s]+|[,;\s]+$/g, '');

  const timed = hints.kind === 'timed' && hints.dueAt !== null;
  return {
    title,
    kind: timed ? 'timed' : 'end_of_day',
    dueAt: timed ? hints.dueAt : null,
    plannedDate: hints.dayOffset !== null ? isoDay(now, offset, hints.dayOffset) : null,
    project,
    section,
    labels,
    priority,
    deadline,
    tokens,
  };
}
