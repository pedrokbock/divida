// Frases de data em português do Brasil que o leitor de criação rápida entende além
// de "hoje", "amanhã" e dias da semana (esses ficam no leitor da voz):
//   "daqui a 3 dias", "em 2 semanas", "dia 15", "15 de janeiro", "próxima semana",
//   "fim de semana", "próximo mês", "sexta que vem" e as recorrências "toda segunda",
//   "todos os dias", "dias úteis", "de segunda a sexta", "todo fim de semana".
// Função pura: `now` e o fuso entram por parâmetro; nunca lê o relógio.
// A recorrência só devolve os dias da semana: quem cria a rotina é features/routines.
import type { UtcOffsetMinutes } from './types';
import type { Weekday } from './routine';

const MINUTE_MS = 60 * 1000;

export interface DatePhrase {
  /** Posição inicial no texto original (inclusive). */
  start: number;
  /** Posição final (exclusive). */
  end: number;
  /** Trecho exato do texto. */
  text: string;
  /** Dias a partir de hoje (0 = hoje), quando a frase diz um dia. */
  dayOffset: number | null;
  /** Dias da semana, quando a frase é uma recorrência. */
  recurrence: Weekday[] | null;
}

// Fronteira de palavra que entende acento (o \b do JS não entende).
const B = '(^|[^a-z0-9à-ÿ])';
const END = '(?![a-z0-9à-ÿ])';
const PREP = '(?:(?:at[eé]|para|pra|em|n[oa]s?)\\s+)?';
const WD = '(?:domingo|segunda|ter[cç]a|quarta|quinta|sexta|s[aá]bado)';
const WD_PLURAL = `${WD}s?(?:[- ]feiras?)?`;
const MONTHS_RE =
  '(janeiro|fevereiro|mar[cç]o|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)';
const NUMBER_WORDS: Record<string, number> = {
  um: 1,
  uma: 1,
  dois: 2,
  duas: 2,
  tres: 3,
  três: 3,
  quatro: 4,
  cinco: 5,
  seis: 6,
  sete: 7,
  oito: 8,
  nove: 9,
  dez: 10,
};
const WEEKDAYS: Record<string, Weekday> = {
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
const MONTH_INDEX: Record<string, number> = {
  janeiro: 0,
  fevereiro: 1,
  marco: 2,
  março: 2,
  abril: 3,
  maio: 4,
  junho: 5,
  julho: 6,
  agosto: 7,
  setembro: 8,
  outubro: 9,
  novembro: 10,
  dezembro: 11,
};

interface Ymd {
  year: number;
  month: number;
  day: number;
  weekday: number;
}

function today(now: number, offset: UtcOffsetMinutes): Ymd {
  const d = new Date(now + offset * MINUTE_MS);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth(),
    day: d.getUTCDate(),
    weekday: d.getUTCDay(),
  };
}

/** Quantos dias do calendário vão de `from` até a data (ano, mês, dia). */
function diffDays(from: Ymd, year: number, month: number, day: number): number {
  const a = Date.UTC(from.year, from.month, from.day);
  const b = Date.UTC(year, month, day);
  return Math.round((b - a) / (24 * 60 * 60 * 1000));
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
}

function weekdayOf(word: string): Weekday {
  return WEEKDAYS[word.toLowerCase()];
}

/** Dias da semana citados numa lista ("segunda, quarta e sexta"). */
function weekdaysIn(list: string): Weekday[] {
  const found = new Set<Weekday>();
  const re = new RegExp(WD, 'g');
  let m: RegExpExecArray | null;
  while ((m = re.exec(list)) !== null) found.add(weekdayOf(m[0]));
  return [...found].sort((a, b) => a - b);
}

type Resolver = (
  m: RegExpExecArray,
  t: Ymd,
) => { dayOffset?: number; recurrence?: Weekday[] } | null;

interface Rule {
  re: RegExp;
  resolve: Resolver;
}

function addMonths(t: Ymd, months: number): number {
  const index = t.month + months;
  const year = t.year + Math.floor(index / 12);
  const month = ((index % 12) + 12) % 12;
  const day = Math.min(t.day, daysInMonth(year, month));
  return diffDays(t, year, month, day);
}

/** Dia `day` do mês: hoje ou depois (este mês, ou o próximo em que ele existir). */
function nextDayOfMonth(t: Ymd, day: number): number {
  for (let i = 0; i < 14; i++) {
    const index = t.month + i;
    const year = t.year + Math.floor(index / 12);
    const month = index % 12;
    if (day > daysInMonth(year, month)) continue;
    const diff = diffDays(t, year, month, day);
    if (diff >= 0) return diff;
  }
  return 0;
}

const RULES: Rule[] = [
  // Recorrência: "todos os dias", "todo dia", "diariamente".
  {
    re: new RegExp(`${B}((?:tod[oa]s?\\s+(?:os\\s+|as\\s+)?dias?|diariamente))${END}`, 'g'),
    resolve: () => ({ recurrence: [0, 1, 2, 3, 4, 5, 6] }),
  },
  // "dias úteis", "de segunda a sexta".
  {
    re: new RegExp(
      `${B}((?:(?:nos|em|todos os|todo)\\s+)?dias\\s+[uú]teis|(?:de\\s+)?segunda\\s+(?:a|à|ate|até)\\s+sexta(?:[- ]feira)?)${END}`,
      'g',
    ),
    resolve: () => ({ recurrence: [1, 2, 3, 4, 5] }),
  },
  // "todo fim de semana", "nos fins de semana".
  {
    re: new RegExp(
      `${B}((?:tod[oa]s?\\s+(?:os\\s+)?|nos\\s+|aos\\s+)(?:fim|fins|final|finais)\\s+de\\s+semana)${END}`,
      'g',
    ),
    resolve: () => ({ recurrence: [0, 6] }),
  },
  // "toda segunda", "todas as segundas", "toda segunda, quarta e sexta".
  {
    re: new RegExp(
      `${B}(tod[oa]s?\\s+(?:(?:as|os|a|o)\\s+)?${WD_PLURAL}(?:\\s*(?:,\\s*e|,|e)\\s*(?:(?:as|os)\\s+)?${WD_PLURAL})*)${END}`,
      'g',
    ),
    resolve: (m) => {
      const days = weekdaysIn(m[2].toLowerCase());
      return days.length > 0 ? { recurrence: days } : null;
    },
  },
  // "daqui a 3 dias", "em 2 semanas", "daqui a um mês".
  {
    re: new RegExp(
      `${B}((?:daqui\\s+(?:a\\s+)?|em\\s+)(\\d{1,3}|um|uma|dois|duas|tr[eê]s|quatro|cinco|seis|sete|oito|nove|dez)\\s+(dias?|semanas?|m[eê]s(?:es)?))${END}`,
      'g',
    ),
    resolve: (m, t) => {
      const raw = m[3];
      const n = /^\d+$/.test(raw) ? Number(raw) : NUMBER_WORDS[raw];
      if (!n || n > 365) return null;
      const unit = m[4];
      if (unit.startsWith('dia')) return { dayOffset: n };
      if (unit.startsWith('semana')) return { dayOffset: n * 7 };
      return { dayOffset: addMonths(t, n) };
    },
  },
  // "15 de janeiro", "dia 15 de janeiro".
  {
    re: new RegExp(`${B}(${PREP}(?:dia\\s+)?(\\d{1,2})\\s+de\\s+${MONTHS_RE})${END}`, 'g'),
    resolve: (m, t) => {
      const day = Number(m[3]);
      const month = MONTH_INDEX[m[4]];
      if (day < 1 || day > 31 || month === undefined) return null;
      for (const year of [t.year, t.year + 1, t.year + 2]) {
        if (day > daysInMonth(year, month)) continue;
        const diff = diffDays(t, year, month, day);
        if (diff >= 0) return { dayOffset: diff };
      }
      return null;
    },
  },
  // "dia 15" (hoje ou o próximo dia 15).
  {
    re: new RegExp(`${B}(${PREP}dia\\s+(\\d{1,2}))${END}`, 'g'),
    resolve: (m, t) => {
      const day = Number(m[3]);
      if (day < 1 || day > 31) return null;
      return { dayOffset: nextDayOfMonth(t, day) };
    },
  },
  // "próxima semana", "semana que vem": a próxima segunda.
  {
    re: new RegExp(`${B}(${PREP}(?:pr[oó]xima\\s+semana|semana\\s+que\\s+vem))${END}`, 'g'),
    resolve: (_m, t) => ({ dayOffset: (1 - t.weekday + 7) % 7 || 7 }),
  },
  // "fim de semana": o sábado que vem (no domingo, hoje).
  {
    re: new RegExp(`${B}(${PREP}(?:(?:este|esse|o)\\s+)?(?:fim|final)\\s+de\\s+semana)${END}`, 'g'),
    resolve: (_m, t) => ({ dayOffset: t.weekday === 0 ? 0 : (6 - t.weekday + 7) % 7 }),
  },
  // "próximo mês", "mês que vem": dia 1 do mês seguinte.
  {
    re: new RegExp(`${B}(${PREP}(?:pr[oó]ximo\\s+m[eê]s|m[eê]s\\s+que\\s+vem))${END}`, 'g'),
    resolve: (_m, t) => ({ dayOffset: diffDays(t, t.year, t.month + 1, 1) }),
  },
  // "sexta que vem": a próxima sexta, sempre depois de hoje.
  {
    re: new RegExp(`${B}(${PREP}(?:(?:a|o)\\s+)?(${WD})(?:[- ]feira)?\\s+que\\s+vem)${END}`, 'g'),
    resolve: (m, t) => {
      const target = weekdayOf(m[3]);
      return { dayOffset: (target - t.weekday + 7) % 7 || 7 };
    },
  },
  // "esta sexta", "essa segunda": a próxima, ou hoje se for hoje.
  {
    re: new RegExp(`${B}(${PREP}(?:n?es[st][ae])\\s+(${WD})(?:[- ]feira)?)${END}`, 'g'),
    resolve: (m, t) => ({ dayOffset: (weekdayOf(m[3]) - t.weekday + 7) % 7 }),
  },
];

/**
 * Acha as frases de data/recorrência do texto, sem sobreposição, na ordem em que
 * aparecem. Quando duas se sobrepõem, vale a que começa antes (e a mais longa).
 */
export function findDatePhrases(text: string, now: number, offset: UtcOffsetMinutes): DatePhrase[] {
  const lower = text.toLowerCase();
  const t = today(now, offset);
  const found: DatePhrase[] = [];
  for (const rule of RULES) {
    const re = new RegExp(rule.re.source, 'g');
    let m: RegExpExecArray | null;
    while ((m = re.exec(lower)) !== null) {
      const start = m.index + m[1].length;
      const end = start + m[2].length;
      // Repõe a fronteira pra não perder o trecho vizinho.
      re.lastIndex = Math.max(end, m.index + 1);
      const got = rule.resolve(m, t);
      if (!got) continue;
      found.push({
        start,
        end,
        text: text.slice(start, end),
        dayOffset: got.dayOffset ?? null,
        recurrence: got.recurrence ?? null,
      });
    }
  }
  found.sort((a, b) => a.start - b.start || b.end - a.end);
  const out: DatePhrase[] = [];
  for (const p of found) {
    if (out.length > 0 && p.start < out[out.length - 1].end) continue;
    out.push(p);
  }
  return out;
}
