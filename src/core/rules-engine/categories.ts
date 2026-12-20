// Bloqueio por categoria (ADR 0015). A categoria do Android é o ponto de partida,
// a correção à mão vence, e os isentos (banco, mapa, mensagem, telefone...) nunca
// entram numa trava por categoria. Funções puras; o Kotlin só recebe pacotes.
import { PROTECTED_PACKAGES, shortVideoTarget } from './rules';
import {
  ALL_APP_CATEGORIES,
  type AppCategory,
  type AppRule,
  type BlockWhen,
  type CategoryApp,
  type CategoryRule,
} from './types';

/** Constantes de ApplicationInfo.CATEGORY_* do Android. -1 (UNDEFINED) e o resto caem em "outros". */
export const ANDROID_CATEGORY = {
  game: 0,
  audio: 1,
  video: 2,
  image: 3,
  social: 4,
  news: 5,
  maps: 6,
  productivity: 7,
  accessibility: 8,
} as const;

export const CATEGORY_LABELS: Readonly<Record<AppCategory, string>> = {
  game: 'Jogos',
  social: 'Redes sociais',
  video: 'Vídeo',
  productivity: 'Produtividade',
  other: 'Outros',
};

/**
 * Isentos além dos protegidos: nunca entram em trava por categoria (PROJETO.md 3.3).
 * Mensagem, WhatsApp, bancos e mapas mais comuns no Brasil. Mapas também são
 * isentos pela categoria MAPS do Android (`isCategoryExempt`).
 */
export const EXEMPT_PACKAGES: readonly string[] = [
  // Mensagem e WhatsApp
  'com.whatsapp',
  'com.whatsapp.w4b',
  'com.google.android.apps.messaging',
  'com.samsung.android.messaging',
  'com.android.mms',
  'org.telegram.messenger',
  'org.thoughtcrime.securesms',
  // Mapas e transporte
  'com.google.android.apps.maps',
  'com.waze',
  'com.ubercab',
  'br.com.easytaxi',
  'com.app99.passenger',
  // Bancos
  'com.nu.production',
  'com.itau',
  'com.itau.iti',
  'com.bradesco',
  'br.com.bb.android',
  'br.com.intermedium',
  'com.santander.app',
  'br.com.gabba.Caixa',
  'br.com.mercadopago.wallet',
  'com.picpay',
  'com.c6bank.app',
  'br.com.sicredi.mobi',
];

/** Categoria de apps que o Android deixa sem categoria, por pacote (só quando o Android não diz). */
export const KNOWN_PACKAGE_CATEGORIES: Readonly<Record<string, AppCategory>> = {
  'com.instagram.android': 'social',
  'com.facebook.katana': 'social',
  'com.twitter.android': 'social',
  'com.snapchat.android': 'social',
  'com.reddit.frontpage': 'social',
  'com.zhiliaoapp.musically': 'video',
  'com.kwai.video': 'video',
  'com.google.android.youtube': 'video',
  'com.netflix.mediaclient': 'video',
};

export function isCategory(value: unknown): value is AppCategory {
  return typeof value === 'string' && (ALL_APP_CATEGORIES as readonly string[]).includes(value);
}

/** Categoria do Android (inteiro de ApplicationInfo.category) para a do produto. */
export function categoryFromAndroid(value: number | null | undefined): AppCategory | null {
  switch (value) {
    case ANDROID_CATEGORY.game:
      return 'game';
    case ANDROID_CATEGORY.video:
      return 'video';
    case ANDROID_CATEGORY.social:
      return 'social';
    case ANDROID_CATEGORY.productivity:
      return 'productivity';
    default:
      // Sem categoria, áudio, foto, notícia, mapa...: o Android não ajuda.
      return null;
  }
}

/** Categoria que vale: correção à mão, senão a do Android, senão pacote conhecido, senão "outros". */
export function effectiveCategory(
  packageName: string,
  androidCategory: number | null | undefined,
  manualCategory: AppCategory | null | undefined,
): AppCategory {
  if (manualCategory != null && isCategory(manualCategory)) return manualCategory;
  return categoryFromAndroid(androidCategory) ?? KNOWN_PACKAGE_CATEGORIES[packageName] ?? 'other';
}

/** O app é isento de trava por categoria? Protegidos, lista fixa ou categoria MAPS do Android. */
export function isCategoryExempt(packageName: string, androidCategory?: number | null): boolean {
  return (
    PROTECTED_PACKAGES.includes(packageName) ||
    EXEMPT_PACKAGES.includes(packageName) ||
    androidCategory === ANDROID_CATEGORY.maps
  );
}

/** Confere as regras por categoria e põe na ordem canônica (a das categorias). */
export function normalizeCategoryRules(
  rules: readonly CategoryRule[],
): { ok: true; value: CategoryRule[] } | { ok: false; error: string } {
  const seen = new Set<AppCategory>();
  for (const rule of rules) {
    if (!isCategory(rule.category)) return { ok: false, error: 'Categoria inválida.' };
    if (rule.when !== 'always' && rule.when !== 'debt') {
      return { ok: false, error: `Regra inválida para ${CATEGORY_LABELS[rule.category]}.` };
    }
    if (seen.has(rule.category)) {
      return { ok: false, error: `${CATEGORY_LABELS[rule.category]} aparece duas vezes.` };
    }
    seen.add(rule.category);
  }
  const value = ALL_APP_CATEGORIES.flatMap((c) =>
    rules.filter((r) => r.category === c).map((r) => ({ category: r.category, when: r.when })),
  );
  return { ok: true, value };
}

export function sameCategoryRules(a: readonly CategoryRule[], b: readonly CategoryRule[]): boolean {
  return (
    a.length === b.length &&
    a.every((ra) => b.some((rb) => rb.category === ra.category && rb.when === ra.when))
  );
}

const WHEN_RANK: Record<BlockWhen, number> = { debt: 1, always: 2 };

/** `next` afrouxa as regras por categoria? Tirar uma categoria ou trocar "sempre" por "com dívida". */
export function loosensCategoryRules(
  current: readonly CategoryRule[],
  next: readonly CategoryRule[],
): boolean {
  return current.some((rc) => {
    const rn = next.find((r) => r.category === rc.category);
    return rn === undefined || WHEN_RANK[rn.when] < WHEN_RANK[rc.when];
  });
}

/**
 * Expande as regras por categoria em regras por app, pros apps instalados.
 * - Isento nunca entra, mesmo estando na categoria.
 * - Instagram e YouTube viram "só vídeo curto" (feed, direct e o resto do YouTube
 *   nunca bloqueiam, PROJETO.md 3.2); os demais, app inteiro.
 * - Um app só entra uma vez, com o mais rígido ("sempre" ganha de "com dívida").
 * Saída em ordem de pacote.
 */
export function expandCategoryRules(
  categoryRules: readonly CategoryRule[],
  apps: readonly CategoryApp[],
): AppRule[] {
  const byPackage = new Map<string, AppRule>();
  for (const app of apps) {
    if (app.exempt === true || isCategoryExempt(app.packageName)) continue;
    const matching = categoryRules.filter((r) => r.category === app.category);
    if (matching.length === 0) continue;
    const when: BlockWhen = matching.some((r) => r.when === 'always') ? 'always' : 'debt';
    const previous = byPackage.get(app.packageName);
    if (previous !== undefined && WHEN_RANK[previous.when] >= WHEN_RANK[when]) continue;
    byPackage.set(app.packageName, {
      packageName: app.packageName,
      label: app.label ?? app.packageName,
      scope: shortVideoTarget(app.packageName) !== null ? 'short_video' : 'app',
      when,
    });
  }
  return [...byPackage.values()].sort((a, b) =>
    a.packageName < b.packageName ? -1 : a.packageName > b.packageName ? 1 : 0,
  );
}
