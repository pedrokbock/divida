// Porta para o backend (PROJETO.md, seção 4.5; contrato final em docs/sync-remoto.md).
// Na v1 só existe o NoopSync. Os três métodos originais continuam valendo; os novos
// (trustedTime, push, pull) entram para a implementação remota da fase 9.
import type {
  Change,
  HeartbeatAck,
  HeartbeatPayload,
  PullResult,
  PushResult,
  TrustedTime,
} from './protocol';

export interface GuardEvent {
  /** Id da linha em guard_events: com ele, reenviar o evento não duplica no servidor. */
  id?: string;
  type: string;
  at: number;
  meta?: Record<string, unknown>;
}

export interface SyncPort {
  /** Atalho de `trustedTime().now`, mantido por compatibilidade. */
  getTrustedTime(): Promise<number>;
  /** Hora confiável com a fonte e a margem de erro. Nunca rejeita: cai para o aparelho. */
  trustedTime(): Promise<TrustedTime>;
  /**
   * Atalho para eventos do focus-guard: vira `push` de mudanças 'guard_event' (op insert).
   * Nunca rejeita: o que não subir fica no outbox.
   */
  sendEvents(events: GuardEvent[]): Promise<void>;
  /** Avisa que o aparelho está vivo e com o bloqueio em pé. Sem payload: só "estou aqui". */
  heartbeat(payload?: HeartbeatPayload): Promise<HeartbeatAck>;
  /** Sobe mudanças do outbox. Idempotente por `${kind}:${id}`. Rejeita só em falha de rede. */
  push(changes: Change[]): Promise<PushResult>;
  /** Baixa mudanças nascidas no servidor depois de `cursor` (null = desde o começo). */
  pull(cursor: string | null): Promise<PullResult>;
}

/** v1: hora do aparelho; eventos ficam só no log local; nada sobe nem desce. */
export class NoopSync implements SyncPort {
  async getTrustedTime(): Promise<number> {
    return Date.now();
  }

  async trustedTime(): Promise<TrustedTime> {
    return { now: Date.now(), source: 'device', uncertaintyMs: null, anchoredAt: null };
  }

  async sendEvents(_events: GuardEvent[]): Promise<void> {}

  async heartbeat(_payload?: HeartbeatPayload): Promise<HeartbeatAck> {
    return { serverTime: null, pullSuggested: false };
  }

  /** Aceita tudo: sem servidor, o outbox não tem para onde ir e não deve crescer. */
  async push(changes: Change[]): Promise<PushResult> {
    return {
      accepted: changes.map((c) => `${c.kind}:${c.id}`),
      rejected: [],
      serverTime: null,
    };
  }

  async pull(cursor: string | null): Promise<PullResult> {
    return { changes: [], cursor, hasMore: false, serverTime: null };
  }
}
