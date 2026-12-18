// "Apagar todos os meus dados": regras e ordem dos passos, sem plataforma.
// Tudo o que mexe no aparelho entra por WipePorts (o real fica em platform.ts),
// pra testar em Node. A espera depende da variante (src/features/variant/config.ts).
import type { Result } from '@/core/rules-engine';

/** Palavra que precisa ser digitada pra confirmar. */
export const CONFIRMATION_WORD = 'APAGAR';

/** Chave em settings com o instante do pedido (só na variante com espera). */
export const WIPE_REQUEST_KEY = 'data_wipe.requested_at';

/** Passos, na ordem em que rodam. */
export const WIPE_STEPS = ['stopGuard', 'guardFiles', 'notifications', 'database'] as const;
export type WipeStep = (typeof WIPE_STEPS)[number];

export interface WipePorts {
  /** Para o serviço de bloqueio e desliga o religamento automático. */
  stopGuard(): Promise<void>;
  /** Apaga snapshot da timeline e o log de eventos do guard. */
  clearGuardFiles(): Promise<void>;
  /** Cancela notificações agendadas e tira as que estão na bandeja. */
  clearNotifications(): Promise<void>;
  /** Esvazia todas as tabelas do SQLite (as migrações ficam). */
  clearDatabase(): Promise<void>;
  /** Pedido de apagar guardado (epoch ms), ou null. */
  getRequestedAt(): Promise<number | null>;
  setRequestedAt(at: number | null): Promise<void>;
}

export type WipeStatus =
  /** Com espera: nada pedido ainda. */
  | { kind: 'idle'; delayMs: number }
  /** Com espera: pedido feito, libera em `availableAt`. */
  | { kind: 'waiting'; requestedAt: number; availableAt: number }
  /** Pode apagar (sem espera, ou a espera já passou). */
  | { kind: 'ready' };

export interface WipeReport {
  /** Passos que falharam (os outros rodaram mesmo assim). */
  failed: WipeStep[];
}

/** Confere a palavra digitada. Espaços nas pontas são ignorados; maiúsculas contam. */
export function isConfirmationValid(text: string): boolean {
  return text.trim() === CONFIRMATION_WORD;
}

/** Estado do pedido. Pura. */
export function computeWipeStatus(
  requestedAt: number | null,
  now: number,
  delayMs: number,
): WipeStatus {
  if (delayMs <= 0) return { kind: 'ready' };
  if (requestedAt === null || !Number.isFinite(requestedAt)) return { kind: 'idle', delayMs };
  const availableAt = requestedAt + delayMs;
  // Relógio voltado pra antes do pedido não encurta a espera: availableAt continua o mesmo.
  if (now < availableAt) return { kind: 'waiting', requestedAt, availableAt };
  return { kind: 'ready' };
}

export function createDataWipe(ports: WipePorts, delayMs: number) {
  async function status(now: number): Promise<WipeStatus> {
    return computeWipeStatus(await ports.getRequestedAt(), now, delayMs);
  }

  /** Começa a contar a espera. Pedido repetido não reinicia a contagem. */
  async function request(now: number): Promise<WipeStatus> {
    if (delayMs > 0 && (await ports.getRequestedAt()) === null) await ports.setRequestedAt(now);
    return status(now);
  }

  async function cancel(): Promise<void> {
    await ports.setRequestedAt(null);
  }

  /**
   * Apaga tudo. Confere de novo a palavra e a espera (a tela pode estar velha).
   * Cada passo roda mesmo se o anterior falhar: o que der pra apagar, apaga.
   * O serviço para primeiro (senão ele reabre o bloqueio) e o banco por último.
   */
  async function execute(confirmation: string, now: number): Promise<Result<WipeReport>> {
    if (!isConfirmationValid(confirmation)) {
      return { ok: false, error: `Digite ${CONFIRMATION_WORD} pra confirmar.` };
    }
    const current = await status(now);
    if (current.kind === 'idle') {
      return { ok: false, error: 'Peça pra apagar primeiro; a espera começa no pedido.' };
    }
    if (current.kind === 'waiting') {
      return { ok: false, error: 'A espera ainda não acabou.' };
    }

    const steps: Record<WipeStep, () => Promise<void>> = {
      stopGuard: ports.stopGuard,
      guardFiles: ports.clearGuardFiles,
      notifications: ports.clearNotifications,
      database: ports.clearDatabase,
    };
    const failed: WipeStep[] = [];
    for (const step of WIPE_STEPS) {
      try {
        await steps[step]();
      } catch (e) {
        console.warn(`[apagar-dados] passo ${step} falhou`, e);
        failed.push(step);
      }
    }
    // O pedido mora na tabela settings e some junto com o banco. Se o banco falhou,
    // o pedido fica, pra dar pra tentar de novo sem esperar outra vez.
    return { ok: true, value: { failed } };
  }

  return { status, request, cancel, execute };
}

export type DataWipe = ReturnType<typeof createDataWipe>;
