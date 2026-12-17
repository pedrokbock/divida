// Instância da porta de sincronização usada pelo app. Na v1 é o NoopSync;
// quando houver backend, troca-se só aqui.
import { NoopSync, type SyncPort } from './sync-port';

export type { GuardEvent, SyncPort } from './sync-port';
export { NoopSync } from './sync-port';

export const syncPort: SyncPort = new NoopSync();
