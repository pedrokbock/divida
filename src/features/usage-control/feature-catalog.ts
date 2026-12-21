// Catálogo de bloqueio por recurso (estilo StayFree): um cartão por rede, cada um com
// interruptores. A v1 liga só o que o Android deixa bloquear: Reels (Instagram), Shorts
// (YouTube), TikTok e Kwai inteiros. As outras opções ficam descritas aqui como
// `planned` (estrutura pronta, sem tela nem regra) pra entrarem depois sem mexer no
// resto. Puro: sem React nem módulo nativo.
import {
  APP_TARGET_PACKAGES,
  CONTENT_TARGET_PACKAGES,
  formatLimit,
  type BlockScope,
  type UsageRule,
} from '@/core/rules-engine';

import type { UsageToday } from './block-state';

/** `available` aparece na tela; `planned` só existe aqui. */
export type FeatureStatus = 'available' | 'planned';

export interface FeatureOption {
  /** Identificador estável ("reels", "shorts", "app"). */
  id: string;
  label: string;
  /** Uma frase pra tela; vazio nas planejadas. */
  description?: string;
  /** O que a regra de "sempre bloqueado" faz ao ligar este recurso. */
  scope: BlockScope;
  status: FeatureStatus;
  /** Precisa do serviço de Accessibility (não existe na variante da loja). */
  needsAccessibility: boolean;
}

export interface NetworkCard {
  id: string;
  label: string;
  packageName: string;
  options: FeatureOption[];
}

const planned = (id: string, label: string): FeatureOption => ({
  id,
  label,
  scope: 'short_video',
  status: 'planned',
  needsAccessibility: true,
});

export const NETWORK_CARDS: readonly NetworkCard[] = [
  {
    id: 'instagram',
    label: 'Instagram',
    packageName: CONTENT_TARGET_PACKAGES.instagram_reels,
    options: [
      {
        id: 'reels',
        label: 'Bloquear Reels',
        description: 'Feed, direct e histórias continuam abrindo.',
        scope: 'short_video',
        status: 'available',
        needsAccessibility: true,
      },
      planned('stories', 'Bloquear histórias'),
      planned('explore', 'Bloquear a aba Explorar'),
    ],
  },
  {
    id: 'youtube',
    label: 'YouTube',
    packageName: CONTENT_TARGET_PACKAGES.youtube_shorts,
    options: [
      {
        id: 'shorts',
        label: 'Bloquear Shorts',
        description: 'O resto do YouTube continua abrindo.',
        scope: 'short_video',
        status: 'available',
        needsAccessibility: true,
      },
      planned('comments', 'Bloquear comentários'),
    ],
  },
  {
    id: 'tiktok',
    label: 'TikTok',
    packageName: APP_TARGET_PACKAGES.tiktok,
    options: [
      {
        id: 'app',
        label: 'Bloquear o app inteiro',
        description: 'O TikTok não separa Reels do resto: tranca tudo.',
        scope: 'app',
        status: 'available',
        needsAccessibility: false,
      },
    ],
  },
  {
    id: 'kwai',
    label: 'Kwai',
    packageName: APP_TARGET_PACKAGES.kwai,
    options: [
      {
        id: 'app',
        label: 'Bloquear o app inteiro',
        description: 'Tranca o Kwai todo.',
        scope: 'app',
        status: 'available',
        needsAccessibility: false,
      },
    ],
  },
];

/** Opções que aparecem na tela, dadas as capacidades do build. */
export function visibleOptions(card: NetworkCard, contentTargets: boolean): FeatureOption[] {
  return card.options.filter(
    (o) => o.status === 'available' && (contentTargets || !o.needsAccessibility),
  );
}

/** Cartões que têm pelo menos uma opção visível neste build. */
export function visibleCards(contentTargets: boolean): NetworkCard[] {
  return NETWORK_CARDS.filter((c) => visibleOptions(c, contentTargets).length > 0);
}

/** A opção está ligada pelas regras de "sempre bloqueado"? App inteiro cobre o recurso. */
export function isOptionOn(
  card: NetworkCard,
  option: FeatureOption,
  rules: readonly UsageRule[],
): boolean {
  const rule = rules.find((r) => r.packageName === card.packageName);
  if (rule === undefined) return false;
  return option.scope === 'app' ? rule.scope === 'app' : true;
}

/** O app inteiro está bloqueado e por isso o recurso nem precisa de interruptor próprio? */
export function isCoveredByWholeApp(
  card: NetworkCard,
  option: FeatureOption,
  rules: readonly UsageRule[],
): boolean {
  return (
    option.scope === 'short_video' &&
    rules.some((r) => r.packageName === card.packageName && r.scope === 'app')
  );
}

/** Quantas opções visíveis estão ligadas, e quantas existem. */
export function countOptions(
  rules: readonly UsageRule[],
  contentTargets: boolean,
): { on: number; total: number } {
  let on = 0;
  let total = 0;
  for (const card of visibleCards(contentTargets)) {
    for (const option of visibleOptions(card, contentTargets)) {
      total += 1;
      if (isOptionOn(card, option, rules)) on += 1;
    }
  }
  return { on, total };
}

/**
 * Lista nova de "sempre bloqueado" depois de ligar ou desligar uma opção.
 * Ligar põe a regra do app com o escopo da opção (nunca fraqueja uma regra que já
 * bloqueia o app inteiro). Desligar tira a regra do app.
 */
export function withOption(
  rules: readonly UsageRule[],
  card: NetworkCard,
  option: FeatureOption,
  on: boolean,
): UsageRule[] {
  const rest = rules.filter((r) => r.packageName !== card.packageName);
  if (!on) return [...rest];
  const current = rules.find((r) => r.packageName === card.packageName);
  const scope: BlockScope = current?.scope === 'app' ? 'app' : option.scope;
  return [...rest, { packageName: card.packageName, label: card.label, scope }];
}

/** Resumo do cartão fechado: "Reels bloqueado", "Nada bloqueado". */
export function cardSummary(
  card: NetworkCard,
  rules: readonly UsageRule[],
  contentTargets: boolean,
): string {
  const on = visibleOptions(card, contentTargets).filter((o) => isOptionOn(card, o, rules));
  if (on.length === 0) return 'Nada bloqueado';
  const rule = rules.find((r) => r.packageName === card.packageName);
  if (rule?.scope === 'app') return 'App inteiro bloqueado';
  return on.map((o) => o.label.replace('Bloquear ', '')).join(', ') + ' bloqueado';
}

/** Linha de tempo gasto hoje, honesta sobre o que o Android consegue medir. */
export function usageNote(card: NetworkCard, option: FeatureOption, usage: UsageToday): string {
  const ms = usage?.get(card.packageName);
  if (option.scope === 'app') {
    return usage === null
      ? 'Sem leitura do uso de hoje.'
      : `Hoje no ${card.label}: ${formatLimit(ms ?? 0)}.`;
  }
  const measured = usage === null ? '' : `Hoje no ${card.label} todo: ${formatLimit(ms ?? 0)}. `;
  return `${measured}O Android mede o app inteiro e não separa o tempo só dos vídeos curtos.`;
}
