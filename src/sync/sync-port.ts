// Porta para um backend futuro (PROJETO.md, seção 4.5). Na v1 só existe o NoopSync.

export interface GuardEvent {
  type: string;
  at: number;
  meta?: Record<string, unknown>;
}

export interface SyncPort {
  getTrustedTime(): Promise<number>;
  sendEvents(events: GuardEvent[]): Promise<void>;
  heartbeat(): Promise<void>;
}

/** v1: hora do aparelho; eventos ficam só no log local. */
export class NoopSync implements SyncPort {
  async getTrustedTime(): Promise<number> {
    return Date.now();
  }

  async sendEvents(_events: GuardEvent[]): Promise<void> {}

  async heartbeat(): Promise<void> {}
}
