// Formatos do sync remoto (docs/sync-remoto.md). Só tipos e constantes: nada de rede aqui.
// O aparelho é a fonte da verdade das tarefas; o servidor é a da hora, do heartbeat e
// da dívida por ausência. Tudo é offline-first: as mudanças vão para um outbox local e
// sobem quando der.

/** Versão do protocolo. Muda só com quebra de formato; o servidor recusa versão desconhecida. */
export const SYNC_PROTOCOL_VERSION = 1;

/** Leitura dos dois relógios do aparelho no mesmo instante. */
export interface DeviceClock {
  /** Relógio de parede (Date.now()); o usuário pode mudar. */
  wall: number;
  /** Monotônico desde o boot (elapsedRealtime), em ms; null se o nativo não informou. */
  elapsed: number | null;
  /** Identifica o boot atual (zera o monotônico); null se desconhecido. */
  bootId: string | null;
}

/** De onde veio a hora usada pelo app. */
export type TimeSource = 'device' | 'server';

export interface TrustedTime {
  /** Instante (epoch ms) considerado verdadeiro agora. */
  now: number;
  source: TimeSource;
  /** Margem de erro estimada em ms; null quando a fonte é o próprio aparelho. */
  uncertaintyMs: number | null;
  /** Hora do servidor na última âncora válida; null sem âncora. */
  anchoredAt: number | null;
}

/** Tipos de registro local que sobem para o servidor. */
export type ChangeKind =
  'task' | 'task_event' | 'contract' | 'guard_event' | 'usage_daily' | 'setting';

/**
 * Uma mudança local, como fica no outbox. A chave de idempotência é `${kind}:${id}`:
 * reenviar a mesma mudança não duplica nada no servidor.
 */
export interface Change<K extends ChangeKind = ChangeKind> {
  kind: K;
  /** Id da linha local (task.id, guard_event.id...); para usage_daily, `${day}:${package}`. */
  id: string;
  /**
   * 'insert': registro só de inserção (eventos, contrato); se já existe, é ignorado.
   * 'upsert': registro com estado (tarefa, setting); o servidor aplica a regra de conflito.
   */
  op: 'insert' | 'upsert';
  /** Contador local, crescente, atribuído ao gravar no outbox. Ordena e desempata. */
  seq: number;
  /** Relógio do aparelho quando a mudança aconteceu. */
  at: DeviceClock;
  /** A linha serializada (mesmos campos do schema local, em camelCase). */
  data: Record<string, unknown>;
}

export type RejectReason =
  /** Formato inválido ou campo faltando: não adianta reenviar. */
  | 'invalid'
  /** Tentou voltar o estado (ex.: tarefa concluída voltar para aberta). */
  | 'regression'
  /** O servidor tem uma versão mais nova vinda do painel; ver `server`. */
  | 'conflict'
  /** Mudança que só o painel pode fazer (ex.: afrouxar contrato antes do prazo). */
  | 'forbidden';

export interface PushRequest {
  protocol: number;
  deviceId: string;
  /** Relógio do aparelho no envio (o servidor compara com o dele). */
  sentAt: DeviceClock;
  changes: Change[];
}

export interface PushResult {
  /** Chaves `${kind}:${id}` aceitas ou já conhecidas (idempotente). Saem do outbox. */
  accepted: string[];
  rejected: { key: string; reason: RejectReason; server?: Record<string, unknown> }[];
  /** Hora do servidor ao responder; null no NoopSync. */
  serverTime: number | null;
}

/** Tipos de mudança que só nascem no servidor ou no painel. */
export type RemoteChangeKind =
  /** O servidor ficou sem heartbeat além do limite com contrato ativo. */
  | 'absence_debt'
  /** Configuração alterada no painel (ex.: horário da notificação da manhã). */
  | 'setting'
  /** Contrato criado pelo painel. */
  | 'contract';

export interface RemoteChange {
  kind: RemoteChangeKind;
  /** Id gerado no servidor; o app grava com esse id (idempotente ao repetir o pull). */
  id: string;
  /** Hora do servidor. */
  at: number;
  data: Record<string, unknown>;
}

export interface PullResult {
  changes: RemoteChange[];
  /** Cursor opaco para o próximo pull; guardar só depois de aplicar `changes`. */
  cursor: string | null;
  hasMore: boolean;
  serverTime: number | null;
}

/** Saúde do bloqueio no momento do heartbeat (vem do focus-guard). */
export interface GuardHealth {
  serviceAlive: boolean;
  usageAccess: boolean;
  overlay: boolean;
  accessibility: boolean;
  /** Versão do snapshot da timeline que o Kotlin está aplicando; null se ausente. */
  timelineVersion: number | null;
}

export interface HeartbeatPayload {
  sentAt: DeviceClock;
  guard: GuardHealth;
  /** Há contrato vigente? Sem contrato, ausência não vira dívida. */
  contractActive: boolean;
  /** Mudanças ainda no outbox (o painel mostra "aparelho atrasado no sync"). */
  pendingChanges: number;
  appVersion: string;
}

export interface HeartbeatAck {
  /** Hora do servidor ao receber; null no NoopSync. */
  serverTime: number | null;
  /** Há mudanças remotas esperando um pull (ex.: dívida por ausência nova). */
  pullSuggested: boolean;
}
