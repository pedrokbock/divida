// Gera o tema a partir de tokens.json (fonte única):
//   - src/constants/tokens.generated.ts  (dados puros; theme.ts reexporta)
//   - modules/focus-guard/.../theme/DividaTheme.kt
//   - modules/p1-alarm/.../theme/DividaTheme.kt
// Uso: npm run tokens   (ou `npm run tokens -- --check` pra só conferir se está em dia)
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const tokens = JSON.parse(readFileSync(resolve(root, 'tokens.json'), 'utf8'));
const checkOnly = process.argv.includes('--check');

const HEADER = 'GERADO por scripts/gen-tokens.mjs a partir de tokens.json. NÃO editar à mão.';

// ---------- TypeScript ----------

function withAliases(palette) {
  const out = { ...palette };
  for (const [legacy, role] of Object.entries(tokens.legacyAliases)) {
    if (legacy.startsWith('$')) continue;
    out[legacy] = palette[role];
  }
  return out;
}

const palettes = { dark: withAliases(tokens.colors.dark), light: withAliases(tokens.colors.light) };

const ts = `// ${HEADER}

/** Paletas por papel (mais os nomes antigos: background, backgroundElement...). */
export const palettes = ${JSON.stringify(palettes, null, 2)} as const;

export type PaletteName = keyof typeof palettes;
export type ThemeColor = keyof (typeof palettes)['dark'];
export type Palette = { readonly [K in ThemeColor]: string };

/** Paleta ÚNICA de prioridade (P1 a P4), por tema. */
export const priorityPalettes = ${JSON.stringify(tokens.priority, null, 2)} as const;

/** 12 cores de projeto/etiqueta, por chave e por tema. */
export const projectPalettes = ${JSON.stringify(tokens.projectColors, null, 2)} as const;
export type ProjectColorKey = keyof (typeof projectPalettes)['dark'];

/** Espaçamento novo (passo de 4). */
export const Space = ${JSON.stringify(tokens.spacing, null, 2)} as const;

/** Espaçamento antigo (Spacing.one, two...), mantido pras telas existentes. */
export const LegacySpacing = ${JSON.stringify(tokens.spacingLegacy, null, 2)} as const;

export const Radius = ${JSON.stringify(tokens.radius, null, 2)} as const;

export const Duration = ${JSON.stringify(tokens.motion.duration, null, 2)} as const;

/** Nome da fonte por papel. No Android o peso vem do nome. */
export const FontFamily = ${JSON.stringify(tokens.fonts, null, 2)} as const;

/** Escala tipográfica já com a família resolvida. */
export const TypeScale = ${JSON.stringify(
  Object.fromEntries(
    Object.entries(tokens.type).map(([k, v]) => [
      k,
      {
        fontFamily: tokens.fonts[v.font],
        fontSize: v.size,
        lineHeight: v.lineHeight,
        letterSpacing: v.letterSpacing,
      },
    ]),
  ),
  null,
  2,
)} as const;
export type TypeVariant = keyof typeof TypeScale;
`;

// ---------- Kotlin ----------

const snake = (s) => s.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toUpperCase();

/** "#RRGGBB" ou "rgba(r,g,b,a)" -> literal Kotlin de cor ARGB. */
function kotlinColor(value) {
  let a = 255;
  let rgb;
  const m = /^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)$/.exec(value);
  if (m) {
    a = Math.round(parseFloat(m[4]) * 255);
    rgb = [m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, '0')).join('');
  } else {
    rgb = value.replace('#', '').toLowerCase();
  }
  return `0x${a.toString(16).padStart(2, '0').toUpperCase()}${rgb.toUpperCase()}.toInt()`;
}

function kotlin(pkg) {
  const colorObj = (name, pal) =>
    `  object ${name} {\n${Object.entries(pal)
      .map(([k, v]) => `    const val ${snake(k)}: Int = ${kotlinColor(v)}`)
      .join('\n')}\n  }`;
  const prioObj = (name, pal) =>
    `  object ${name} {\n${Object.entries(pal)
      .map(([k, v]) => `    const val P${k}: Int = ${kotlinColor(v)}`)
      .join('\n')}\n  }`;
  const dimen = (obj) =>
    Object.entries(obj)
      .map(([k, v]) => `    const val ${snake(k)}: Int = ${v}`)
      .join('\n');
  return `// ${HEADER}
package ${pkg}

/**
 * Cores (ARGB), raios (dp), espaçamentos (dp) e durações (ms) do design system
 * Grafite 2. As Activities nativas leem daqui em vez de repetir hex.
 */
object DividaTheme {
${colorObj('Dark', tokens.colors.dark)}

${colorObj('Light', tokens.colors.light)}

  /** Prioridades P1 a P4 (paleta única por tema). */
${prioObj('PriorityDark', tokens.priority.dark)}

${prioObj('PriorityLight', tokens.priority.light)}

  /** Raios em dp. */
  object Radius {
${dimen(tokens.radius)}
  }

  /** Espaçamentos em dp. */
  object Space {
${dimen(tokens.spacing)}
  }

  /** Durações de animação em ms. */
  object Duration {
${dimen(tokens.motion.duration)}
  }
}
`;
}

// ---------- Escrita ----------

async function format(code, filepath) {
  const prettier = await import('prettier');
  const config = (await prettier.resolveConfig(filepath)) ?? {};
  return prettier.format(code, { ...config, filepath });
}

const outputs = [
  [
    resolve(root, 'src/constants/tokens.generated.ts'),
    await format(ts, resolve(root, 'src/constants/tokens.generated.ts')),
  ],
  [
    resolve(
      root,
      'modules/focus-guard/android/src/main/java/dev/pedro/divida/focusguard/theme/DividaTheme.kt',
    ),
    kotlin('dev.pedro.divida.focusguard.theme'),
  ],
  [
    resolve(
      root,
      'modules/p1-alarm/android/src/main/java/dev/pedro/divida/p1alarm/theme/DividaTheme.kt',
    ),
    kotlin('dev.pedro.divida.p1alarm.theme'),
  ],
];

let stale = false;
for (const [file, content] of outputs) {
  const current = existsSync(file) ? readFileSync(file, 'utf8') : null;
  if (current === content) continue;
  if (checkOnly) {
    stale = true;
    console.error(`Desatualizado: ${file}`);
    continue;
  }
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
  console.log(`Gerado: ${file}`);
}
if (checkOnly && stale) {
  console.error('Rode `npm run tokens`.');
  process.exit(1);
}
