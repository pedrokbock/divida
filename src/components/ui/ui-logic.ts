// Lógica pura dos componentes de src/components/ui (sem React nem React Native),
// pra poder testar no Node. Os componentes só chamam estas funções.

/** Menor área de toque aceita (dp), padrão de acessibilidade do Android. */
export const MIN_TOUCH = 48;

/**
 * Folga de toque (hitSlop) pra um elemento de `size` dp chegar a `MIN_TOUCH`.
 * Elemento já grande o bastante não precisa de folga.
 */
export function touchSlop(size: number, min: number = MIN_TOUCH): number {
  return Math.max(0, Math.ceil((min - size) / 2));
}

/** Converte "#RRGGBB" em "#RRGGBBAA" com a opacidade pedida (0 a 1). */
export function withAlpha(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const a = Math.round(Math.min(1, Math.max(0, alpha)) * 255);
  return `#${clean}${a.toString(16).padStart(2, '0').toUpperCase()}`;
}

function channel(v: number): number {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/** Luminância relativa WCAG de "#RRGGBB". */
export function luminance(hex: string): number {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** Razão de contraste WCAG entre duas cores "#RRGGBB" (1 a 21). */
export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Cor composta de `fg` com opacidade `alpha` sobre `bg` (ambas "#RRGGBB"). */
export function blend(fg: string, bg: string, alpha: number): string {
  const f = fg.replace('#', '');
  const b = bg.replace('#', '');
  const mix = (i: number) => {
    const x = parseInt(f.slice(i, i + 2), 16);
    const y = parseInt(b.slice(i, i + 2), 16);
    return Math.round(x * alpha + y * (1 - alpha))
      .toString(16)
      .padStart(2, '0');
  };
  return `#${mix(0)}${mix(2)}${mix(4)}`.toUpperCase();
}

export type ButtonSize = 'lg' | 'md' | 'sm';

/** Altura visual de cada tamanho de botão (dp). Abaixo de 48 ganha hitSlop. */
export const BUTTON_HEIGHT: Record<ButtonSize, number> = { lg: 52, md: 44, sm: 36 };

/** Folga vertical de toque do botão, pra a área chegar a 48dp. */
export function buttonSlop(size: ButtonSize): number {
  return touchSlop(BUTTON_HEIGHT[size]);
}

/** Fração da altura da folha arrastada pra baixo que fecha. */
export const SHEET_CLOSE_FRACTION = 0.35;
/** Velocidade (dp/s) pra baixo que fecha a folha mesmo com pouco arrasto. */
export const SHEET_CLOSE_VELOCITY = 800;

/** Decide se o gesto de arrastar a folha deve fechá-la. */
export function shouldCloseSheet(translationY: number, velocityY: number, height: number): boolean {
  if (velocityY > SHEET_CLOSE_VELOCITY) return true;
  if (height <= 0) return false;
  return translationY > height * SHEET_CLOSE_FRACTION;
}

/** Arrasto da folha: nunca sobe além do topo (resistência pra cima = 0). */
export function clampSheetOffset(translationY: number): number {
  return Math.max(0, translationY);
}

export type PriorityValue = 1 | 2 | 3 | 4;

export interface CheckVisual {
  /** Cor da borda do círculo. */
  ring: string;
  /** Cor de fundo (vazio = sem preenchimento). */
  fill: string | null;
}

/**
 * Aparência do círculo de conclusão. Aberto: borda na cor da prioridade e fundo a 14%
 * (P4 sem fundo, borda neutra). Concluído: preenchido com a cor de sucesso.
 */
export function checkVisual(
  priority: PriorityValue,
  done: boolean,
  colors: { priority: Record<PriorityValue, string>; borderStrong: string; success: string },
): CheckVisual {
  if (done) return { ring: colors.success, fill: colors.success };
  if (priority === 4) return { ring: colors.borderStrong, fill: null };
  const color = colors.priority[priority];
  return { ring: color, fill: withAlpha(color, 0.14) };
}

/** Rótulo de acessibilidade do círculo de conclusão. */
export function checkLabel(title: string, done: boolean, locked: boolean): string {
  if (locked) return `${title}, não pode ser concluída agora`;
  return done ? `${title}, concluída. Toque para reabrir` : `Concluir ${title}`;
}

/**
 * Visibilidade do FAB ao rolar: some rolando pra baixo, volta rolando pra cima.
 * Movimentos menores que `threshold` dp são ignorados (evita tremida).
 */
export function nextFabVisible(prevY: number, y: number, visible: boolean, threshold = 8): boolean {
  if (y <= 0) return true;
  const delta = y - prevY;
  if (Math.abs(delta) < threshold) return visible;
  return delta < 0;
}
