// Markdown básico da descrição da tarefa, renderizado de forma leve (sem biblioteca):
// títulos (#), listas (-, *, 1.), caixas ([ ] e [x]), bloco de código (```), e no meio
// do texto **negrito**, *itálico*, `código`, [texto](link) e links soltos.
// Função pura: só devolve a estrutura; quem desenha é markdown-view.tsx.

export interface Inline {
  text: string;
  bold?: boolean;
  italic?: boolean;
  code?: boolean;
  /** Só http(s) e mailto. */
  href?: string;
}

export type Block =
  | { type: 'paragraph'; inlines: Inline[] }
  | { type: 'heading'; level: 1 | 2 | 3; inlines: Inline[] }
  | { type: 'bullet'; inlines: Inline[]; checked: boolean | null }
  | { type: 'number'; index: number; inlines: Inline[] }
  | { type: 'code'; text: string };

const INLINE_RE =
  /(\*\*[^*\n]+\*\*|__[^_\n]+__|`[^`\n]+`|\[[^\]\n]+\]\([^)\s]+\)|https?:\/\/[^\s)<>]+|\*[^*\s][^*\n]*\*|_[^_\s][^_\n]*_)/g;

function safeHref(url: string): string | undefined {
  return /^(https?:\/\/|mailto:)/i.test(url) ? url : undefined;
}

/** Quebra uma linha nos trechos com estilo. Marcação sem par fica como texto. */
export function parseInline(line: string): Inline[] {
  const out: Inline[] = [];
  let cursor = 0;
  const push = (item: Inline) => {
    if (item.text !== '') out.push(item);
  };
  for (const m of line.matchAll(INLINE_RE)) {
    const start = m.index ?? 0;
    push({ text: line.slice(cursor, start) });
    const raw = m[0];
    if (raw.startsWith('**') || raw.startsWith('__')) {
      push({ text: raw.slice(2, -2), bold: true });
    } else if (raw.startsWith('`')) {
      push({ text: raw.slice(1, -1), code: true });
    } else if (raw.startsWith('[')) {
      const close = raw.indexOf('](');
      const label = raw.slice(1, close);
      const href = safeHref(raw.slice(close + 2, -1));
      push(href ? { text: label, href } : { text: raw });
    } else if (/^https?:/i.test(raw)) {
      // Pontuação colada no fim do link não faz parte dele.
      const trimmed = raw.replace(/[.,;:!?]+$/, '');
      push({ text: trimmed, href: trimmed });
      push({ text: raw.slice(trimmed.length) });
    } else {
      push({ text: raw.slice(1, -1), italic: true });
    }
    cursor = start + raw.length;
  }
  push({ text: line.slice(cursor) });
  return out.length > 0 ? out : [{ text: '' }];
}

const HEADING_RE = /^(#{1,3})\s+(.*)$/;
const BULLET_RE = /^\s*[-*•]\s+(.*)$/;
const NUMBER_RE = /^\s*(\d{1,3})[.)]\s+(.*)$/;
const CHECK_RE = /^\[( |x|X)\]\s+(.*)$/;

/** Estrutura da descrição. Linha em branco separa parágrafos; quebra simples continua o parágrafo. */
export function parseMarkdown(source: string): Block[] {
  const blocks: Block[] = [];
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  let paragraph: string[] = [];
  const flush = () => {
    if (paragraph.length > 0) {
      blocks.push({ type: 'paragraph', inlines: parseInline(paragraph.join('\n')) });
      paragraph = [];
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim().startsWith('```')) {
      flush();
      const code: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) code.push(lines[i++]);
      blocks.push({ type: 'code', text: code.join('\n') });
      continue;
    }
    if (line.trim() === '') {
      flush();
      continue;
    }
    const heading = HEADING_RE.exec(line);
    if (heading) {
      flush();
      blocks.push({
        type: 'heading',
        level: heading[1].length as 1 | 2 | 3,
        inlines: parseInline(heading[2]),
      });
      continue;
    }
    const bullet = BULLET_RE.exec(line);
    if (bullet) {
      flush();
      const check = CHECK_RE.exec(bullet[1]);
      blocks.push({
        type: 'bullet',
        checked: check ? check[1] !== ' ' : null,
        inlines: parseInline(check ? check[2] : bullet[1]),
      });
      continue;
    }
    const number = NUMBER_RE.exec(line);
    if (number) {
      flush();
      blocks.push({ type: 'number', index: Number(number[1]), inlines: parseInline(number[2]) });
      continue;
    }
    paragraph.push(line.trim());
  }
  flush();
  return blocks;
}
