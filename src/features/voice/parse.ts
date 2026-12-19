// Parser do texto ditado (fase 8, docs/spikes/8-voz.md). Função pura: extrai pistas de
// prazo ("amanhã", "até as 18h", "fim do dia") e devolve o resto como título.
// Só SUGERE tipo e horário: o formulário mostra e o Pedro confirma na tela.
// Não depende de pacote nem do relógio: `now` e o fuso vêm por parâmetro.
import type { TaskKind, UtcOffsetMinutes } from '@/core/rules-engine';

const MINUTE_MS = 60 * 1000;

export interface DictationHints {
  /** Texto sem as pistas de prazo, com a primeira letra maiúscula. */
  title: string;
  /** Tipo sugerido; null quando o texto não deu pista. */
  kind: TaskKind | null;
  /** Só para kind 'timed'. Em 'end_of_day' quem calcula é o computeDueAt. */
  dueAt: number | null;
  /** Dias a partir de hoje (0 = hoje), se o texto disse o dia. */
  dayOffset: number | null;
  /** Horário dito, se houver. */
  time: { hour: number; minute: number } | null;
  /** Trechos reconhecidos, na ordem do texto (pra destacar na tela). */
  matches: string[];
}

interface Span {
  start: number;
  end: number;
}

interface LocalDate {
  year: number;
  month: number;
  day: number;
  weekday: number;
  minutes: number;
}

// Fronteira de palavra que entende acento (o \b do JS não entende).
const B = '(^|[^a-z0-9à-ÿ])';
const END = '(?![a-z0-9à-ÿ])';
const PREP = '(?:(?:at[eé]|para|pra|para as|pra as)\\s+)?';

const DAY_RE = new RegExp(
  `${B}(${PREP}(?:(?:o|a)\\s+)?(depois de amanh[aã]|amanh[aã]|hoje))${END}`,
);
const WEEKDAY_RE = new RegExp(
  `${B}((?:(?:at[eé]|na|no|para|pra)\\s+)?(?:(?:a|o)\\s+)?(?:(pr[oó]xim[ao])\\s+)?` +
    `(domingo|segunda|ter[cç]a|quarta|quinta|sexta|s[aá]bado)(?:[- ]feira)?)${END}`,
);
const END_OF_DAY_RE = new RegExp(`${B}((?:at[eé]\\s+)?(?:o\\s+)?(?:fim|final) do dia)${END}`);
const NOON_RE = new RegExp(
  `${B}(${PREP}(?:(?:ao|à|a|o|as|às)\\s+)?(meio[- ]dia|meia[- ]noite)(?: e (meia))?)${END}`,
);
// "18h", "18h30", "18:30", "18 horas", "às 6 da tarde", "às 9 e meia".
const TIME_RE = new RegExp(
  `${B}(${PREP}(?:(?:[aà]s?)\\s+)?(\\d{1,2})(?:(?:\\s*h(?:oras?)?|:)\\s*(\\d{2})?)?` +
    `(?: e (meia|\\d{1,2})(?: minutos)?)?` +
    `(?:\\s+(da manh[aã]|da tarde|da noite|da madrugada))?)${END}`,
);

const WEEKDAYS: Record<string, number> = {
  domingo: 0,
  segunda: 1,
  terca: 2,
  terça: 2,
  quarta: 3,
  quinta: 4,
  sexta: 5,
  sabado: 6,
  sábado: 6,
};

// Restos que sobram nas pontas do título depois de tirar as pistas.
const EDGE_WORDS = /^(?:at[eé]|para|pra|[aà]s?|e|o|no|na|de)$/;

function localDate(instant: number, offset: UtcOffsetMinutes): LocalDate {
  const d = new Date(instant + offset * MINUTE_MS);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth(),
    day: d.getUTCDate(),
    weekday: d.getUTCDay(),
    minutes: d.getUTCHours() * 60 + d.getUTCMinutes(),
  };
}

function toInstant(
  base: LocalDate,
  dayOffset: number,
  hour: number,
  minute: number,
  offset: UtcOffsetMinutes,
): number {
  return Date.UTC(base.year, base.month, base.day + dayOffset, hour, minute) - offset * MINUTE_MS;
}

/** Acha a primeira ocorrência; o grupo 1 é a fronteira, o 2 é o trecho inteiro. */
function find(re: RegExp, lower: string): { m: RegExpExecArray; span: Span } | null {
  const m = re.exec(lower);
  if (!m) return null;
  const start = m.index + m[1].length;
  return { m, span: { start, end: start + m[2].length } };
}

function parseClock(m: RegExpExecArray): { hour: number; minute: number } | null {
  const raw = m[2];
  const hasMarker = /\d\s*(?:h|:)/.test(raw);
  const period = m[6];
  // "às 6" ou "até as 6"; "as" sozinho não conta ("pegar as 2 caixas").
  const hasPreposition = /(?:^|\s)às\s+\d/.test(raw) || /(?:at[eé]|para|pra)\s+as\s+\d/.test(raw);
  // Número solto ("comprar 2 pães") não é horário: precisa de h/:/horas, período ou "às".
  if (!hasMarker && !period && !hasPreposition) return null;

  let hour = Number(m[3]);
  let minute = m[4] ? Number(m[4]) : 0;
  if (m[5]) minute = m[5] === 'meia' ? 30 : Number(m[5]);
  if (period && /tarde|noite/.test(period) && hour < 12) hour += 12;
  if (period && /manh/.test(period) && hour === 12) hour = 0;
  if (hour > 23 || minute > 59) return null;
  return { hour, minute };
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function cleanTitle(original: string, spans: Span[]): string {
  let text = original;
  // Tira de trás pra frente pra não mexer nos índices dos trechos anteriores.
  for (const s of [...spans].sort((a, b) => b.start - a.start)) {
    text = `${text.slice(0, s.start)} ${text.slice(s.end)}`;
  }
  const words = text
    .replace(/\s+([,.;!?])/g, '$1')
    .split(/\s+/)
    .filter(Boolean);
  const strip = (w: string) => w.toLowerCase().replace(/[,.;!?]+$/, '');
  while (words.length > 0 && EDGE_WORDS.test(strip(words[words.length - 1]))) words.pop();
  while (words.length > 0 && EDGE_WORDS.test(strip(words[0]))) words.shift();
  return capitalize(
    words
      .join(' ')
      .replace(/^[,.;\s]+|[,;\s]+$/g, '')
      .trim(),
  );
}

/**
 * Lê o texto ditado e sugere tipo e prazo.
 * - Horário ("às 18h", "6 da tarde", "meio-dia") → 'timed'. Sem dia dito e com o
 *   horário já passado hoje, sugere amanhã.
 * - "fim do dia", "hoje" ou "meia-noite" sem horário → 'end_of_day'.
 * - Dia futuro sem horário ("amanhã", "na sexta") → 'timed' às 23h59 daquele dia,
 *   porque 'end_of_day' só existe para hoje (o computeDueAt decide o dia).
 * Não valida a regra de 1h de rascunho: isso é do computeDueAt, na hora de salvar.
 */
export function parseDictation(
  text: string,
  now: number,
  offset: UtcOffsetMinutes,
): DictationHints {
  const lower = text.toLowerCase();
  const base = localDate(now, offset);
  const spans: Span[] = [];
  let dayOffset: number | null = null;
  let time: { hour: number; minute: number } | null = null;
  let endOfDay = false;

  const day = find(DAY_RE, lower);
  if (day) {
    const word = day.m[3];
    dayOffset = word.startsWith('depois') ? 2 : word.startsWith('amanh') ? 1 : 0;
    spans.push(day.span);
  } else {
    const weekday = find(WEEKDAY_RE, lower);
    if (weekday) {
      const target = WEEKDAYS[weekday.m[4]];
      let diff = (target - base.weekday + 7) % 7;
      if (diff === 0 && weekday.m[3]) diff = 7;
      dayOffset = diff;
      spans.push(weekday.span);
    }
  }

  const eod = find(END_OF_DAY_RE, lower);
  if (eod) {
    endOfDay = true;
    spans.push(eod.span);
  }

  const noon = find(NOON_RE, lower);
  if (noon) {
    if (noon.m[3].startsWith('meia')) endOfDay = true;
    else time = { hour: 12, minute: noon.m[4] ? 30 : 0 };
    spans.push(noon.span);
  } else if (!endOfDay) {
    // Procura horário só fora dos trechos já reconhecidos.
    const re = new RegExp(TIME_RE.source, 'g');
    let m: RegExpExecArray | null;
    while ((m = re.exec(lower)) !== null) {
      const clock = parseClock(m);
      if (clock) {
        const start = m.index + m[1].length;
        time = clock;
        spans.push({ start, end: start + m[2].length });
        break;
      }
      re.lastIndex = m.index + Math.max(1, m[1].length);
    }
  }

  let kind: TaskKind | null = null;
  let dueAt: number | null = null;
  if (time) {
    kind = 'timed';
    const said = dayOffset ?? (time.hour * 60 + time.minute <= base.minutes ? 1 : 0);
    dayOffset = said;
    dueAt = toInstant(base, said, time.hour, time.minute, offset);
  } else if (dayOffset !== null && dayOffset > 0) {
    kind = 'timed';
    dueAt = toInstant(base, dayOffset, 23, 59, offset);
  } else if (endOfDay || dayOffset === 0) {
    kind = 'end_of_day';
  }

  spans.sort((a, b) => a.start - b.start);
  return {
    title: cleanTitle(text, spans),
    kind,
    dueAt,
    dayOffset,
    time,
    matches: spans.map((s) => text.slice(s.start, s.end)),
  };
}
