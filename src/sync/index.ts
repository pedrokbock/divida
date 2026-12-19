// Instância da porta de sincronização usada pelo app. Na v1 é o NoopSync;
// quando houver backend, troca-se só aqui.
import { NoopSync, type SyncPort } from './sync-port';

export type { GuardEvent, SyncPort } from './sync-port';
export { NoopSync } from './sync-port';
export * from './protocol';
export {
  ANCHOR_MAX_AGE_MS,
  ANCHOR_MAX_RTT_MS,
  CLOCK_SKEW_ALERT_MS,
  anchorFromRoundTrip,
  betterAnchor,
  clockSkew,
  isClockTampered,
  trustedNow,
} from './trusted-time';
export type { TimeAnchor } from './trusted-time';

export const syncPort: SyncPort = new NoopSync();
