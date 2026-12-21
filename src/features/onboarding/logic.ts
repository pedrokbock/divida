// Lógica pura do onboarding de primeiro uso: quando mostrar e quais passos entram.
// Sem React nem módulo nativo; quem chama passa o que falta de permissão.
import type { PermissionKind } from 'focus-guard';

import { essentialFor, type Feature } from '@/features/permissions/requirements';

/** Chave em `settings`. O sufixo permite refazer o onboarding numa versão futura. */
export const ONBOARDING_KEY = 'onboarding_done_v1';

export type OnboardingStepId = 'debt' | 'contract' | 'blocking' | 'reminders';

export interface OnboardingStep {
  id: OnboardingStepId;
  title: string;
  message: string;
  /** Passo que pede permissão: o recurso que a justifica (reaproveita requireFeature). */
  feature?: Feature;
  /** Rótulo do botão que pede a permissão. */
  askLabel?: string;
}

const STEPS: Record<OnboardingStepId, OnboardingStep> = {
  debt: {
    id: 'debt',
    title: 'Tarefa vencida tranca os vídeos curtos',
    message:
      'Se uma tarefa vence e você não fez, Reels, Shorts, TikTok e Kwai ficam trancados. Concluir ou arquivar com justificativa destranca. Feed, direct e o resto do YouTube nunca são bloqueados.',
  },
  contract: {
    id: 'contract',
    title: 'Um contrato de 21 dias',
    message:
      'A rigidez que você escolhe fica travada por 21 dias. Endurecer vale na hora; afrouxar só depois do prazo e com espera de 24 horas. Na primeira hora a tarefa ainda é rascunho; depois disso, só conclui.',
  },
  blocking: {
    id: 'blocking',
    title: 'Deixe o bloqueio funcionar',
    message:
      'Para saber qual app está aberto e mostrar a tela de bloqueio por cima dele, o Dívida precisa de acesso ao uso e de sobreposição. Para travar só os vídeos curtos, também da acessibilidade. Tudo fica no seu celular.',
    feature: 'blockShortVideo',
    askLabel: 'Ativar o bloqueio',
  },
  reminders: {
    id: 'reminders',
    title: 'Avisos antes de vencer',
    message:
      'Com as notificações ligadas, o Dívida avisa quando uma tarefa está perto de vencer, antes de virar dívida.',
    feature: 'reminders',
    askLabel: 'Ativar avisos',
  },
};

/** O onboarding abre quando a marca em `settings` ainda não existe. */
export function shouldShowOnboarding(stored: string | null): boolean {
  return stored !== '1';
}

/**
 * Passos da sequência. Os de permissão só entram quando o módulo nativo existe e
 * ainda falta algo do que o recurso exige: quem já concedeu não vê o pedido de novo.
 */
export function onboardingSteps(
  nativeAvailable: boolean,
  missing: readonly PermissionKind[],
): OnboardingStep[] {
  const steps: OnboardingStep[] = [STEPS.debt, STEPS.contract];
  if (!nativeAvailable) return steps;
  for (const id of ['blocking', 'reminders'] as const) {
    const feature = STEPS[id].feature as Feature;
    if (essentialFor([feature]).some((k) => missing.includes(k))) steps.push(STEPS[id]);
  }
  return steps;
}

/** Quantos segmentos da barra estão cheios no passo `index` (0-based): o atual conta. */
export function filledSegments(index: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(Math.max(index + 1, 0), total);
}

/** Próximo passo, ou null quando era o último (hora de concluir). */
export function nextStepIndex(index: number, total: number): number | null {
  return index + 1 < total ? index + 1 : null;
}
