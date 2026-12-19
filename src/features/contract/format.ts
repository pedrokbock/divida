// Textos da tela Controle de uso (contrato). Funções puras (datas no fuso do aparelho).
import { format } from 'date-fns';

import {
  shortVideoTarget,
  type AppRule,
  type BlockScope,
  type BlockWhen,
  type Contract,
} from '@/core/rules-engine';

/** "Reels" ou "Shorts", conforme o app; null se o app não tem bloqueio só de vídeo curto. */
export function shortVideoName(packageName: string): string | null {
  const target = shortVideoTarget(packageName);
  if (target === 'instagram_reels') return 'Reels';
  if (target === 'youtube_shorts') return 'Shorts';
  return null;
}

export function scopeLabel(rule: Pick<AppRule, 'packageName' | 'scope'>): string {
  return rule.scope === 'app'
    ? 'app inteiro'
    : `só ${shortVideoName(rule.packageName) ?? 'vídeo curto'}`;
}

export const WHEN_LABELS: Record<BlockWhen, string> = {
  always: 'sempre',
  debt: 'com dívida',
};

export const SCOPE_OPTIONS_LABEL: Record<BlockScope, string> = {
  app: 'App inteiro',
  short_video: 'Só vídeo curto',
};

/** dd/mm */
export function formatDay(at: number): string {
  return format(at, 'dd/MM');
}

/** dd/mm às hh:mm */
export function formatDayTime(at: number): string {
  return format(at, "dd/MM 'às' HH:mm");
}

/** "Instagram: só Reels, com dívida" */
export function describeRule(rule: AppRule): string {
  return `${rule.label}: ${scopeLabel(rule)}, ${WHEN_LABELS[rule.when]}`;
}

/** Uma regra por linha, por nome do app. */
export function describeRules(c: Pick<Contract, 'rules'>): string {
  if (c.rules.length === 0) return 'Nenhum app';
  return [...c.rules]
    .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'))
    .map(describeRule)
    .join('\n');
}

/**
 * Explica o efeito de uma mudança já planejada pelo rules-engine.
 * Vale agora: endurece (ou assina) e renova a trava. Vale no futuro: afrouxa.
 */
export function describePlannedChange(
  planned: Contract,
  now: number,
  opts: { hasActive: boolean; scheduled: Contract | null },
): string {
  const parts: string[] = [];
  if (planned.effectiveAt <= now) {
    parts.push(
      opts.hasActive
        ? `A mudança só endurece, então vale agora e renova a trava até ${formatDay(planned.lockedUntil)}.`
        : `O contrato vale agora e fica travado até ${formatDay(planned.lockedUntil)}.`,
    );
  } else {
    parts.push(
      `A mudança afrouxa o contrato, então só vale em ${formatDayTime(planned.effectiveAt)}. Até lá, continua o que está valendo.`,
    );
  }
  if (opts.scheduled) {
    parts.push(
      `O afrouxamento agendado para ${formatDayTime(opts.scheduled.effectiveAt)} será substituído.`,
    );
  }
  return parts.join(' ');
}
