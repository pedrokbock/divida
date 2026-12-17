// Textos da tela do contrato. Funções puras (datas no fuso do aparelho).
import { format } from 'date-fns';

import type { AppTarget, ContentTarget, Contract } from '@/core/rules-engine';

export const TARGET_LABELS: Record<AppTarget | ContentTarget, string> = {
  tiktok: 'TikTok (app inteiro)',
  kwai: 'Kwai (app inteiro)',
  instagram_reels: 'Reels do Instagram',
  youtube_shorts: 'Shorts do YouTube',
};

/** dd/mm */
export function formatDay(at: number): string {
  return format(at, 'dd/MM');
}

/** dd/mm às hh:mm */
export function formatDayTime(at: number): string {
  return format(at, "dd/MM 'às' HH:mm");
}

export function describeTargets(c: Pick<Contract, 'apps' | 'content'>): string {
  const labels = [...c.apps, ...c.content].map((t) => TARGET_LABELS[t]);
  return labels.length > 0 ? labels.join(', ') : 'nenhum alvo';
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
        ? `Endurecer vale agora e renova a trava até ${formatDay(planned.lockedUntil)}.`
        : `O contrato vale agora e fica travado até ${formatDay(planned.lockedUntil)}.`,
    );
  } else {
    parts.push(`Afrouxar só vale em ${formatDayTime(planned.effectiveAt)}.`);
  }
  if (opts.scheduled) {
    parts.push(
      `O afrouxamento agendado para ${formatDayTime(opts.scheduled.effectiveAt)} será substituído.`,
    );
  }
  return parts.join(' ');
}
