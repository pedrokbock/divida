// Formato do backup em JSON: montar, serializar e validar. Funções puras (não
// abrem o banco nem arquivo), testadas em format.test.ts.
//
// Formato versionado: `formatVersion` sobe quando o formato muda de um jeito que
// um app antigo não entenderia. Um app só importa versões que conhece; backup de
// versão mais nova é recusado com pedido pra atualizar o app.
//
// A regra de quando o import é permitido (só com o banco vazio) fica em
// checkImportAllowed, também aqui, pra ser testada sem banco.
import {
  ALL_APP_TARGETS,
  ALL_CONTENT_TARGETS,
  DEFAULT_PRIORITY,
  INBOX_PROJECT_ID,
  isCategory,
  isValidColor,
  legacyRules,
  normalizeCategoryRules,
  normalizeTimeLimits,
  type AppCategory,
  type AppRule,
  type AppTarget,
  type ContentTarget,
  type CategoryRule,
  type Contract,
  type TimeLimitRule,
  type Label,
  type Priority,
  type Project,
  type Result,
  type Section,
  type TaskEventType,
  type TaskKind,
  type TaskStatus,
} from '@/core/rules-engine';

import { categoryRulesSchema, parseRules, timeLimitsSchema } from '@/features/contract/mapping';

export const BACKUP_APP_ID = 'divida';
/**
 * 7: lembrete próprio da tarefa (`reminderOffsetMin`). Backup 1 a 6 não tem e importa sem lembrete.
 * 6: descrição e duração da tarefa (`description`, `durationMin`). Backup 1 a 5 não tem e
 *   importa sem descrição e sem duração.
 * 5: limite de tempo por dia (ADR 0017): `timeLimits` no contrato. Backup 1 a 4 não
 * tem e importa sem limites.
 * 4: categorias de apps (ADR 0015): `categoryRules` no contrato e a lista
 * `appCategories` (categoria do Android e correção manual). Backup 1 a 3 não tem
 * nada disso e importa com "sem regra por categoria" e sem correções.
 * 3: modelo de tarefas no estilo Todoist (ADR 0014): projetos, seções, etiquetas,
 * prioridade, sub-tarefas, data planejada e prazo nulo. O 2 (contratos com `rules`,
 * 18/12/2026) e o 1 (`apps` e `content`) ainda importam: o que faltar ganha o padrão.
 */
export const BACKUP_FORMAT_VERSION = 7;

/**
 * Chaves de settings que são do aparelho, não do usuário: não saem no backup e,
 * se vierem num arquivo, são ignoradas no import.
 * - guard.timeline_version: contador do snapshot gravado neste aparelho.
 */
export const DEVICE_LOCAL_SETTING_KEYS: readonly string[] = ['guard.timeline_version'];

const TASK_KINDS: readonly TaskKind[] = ['end_of_day', 'timed'];
const TASK_STATUSES: readonly TaskStatus[] = ['open', 'done', 'archived'];
const TASK_EVENT_TYPES: readonly TaskEventType[] = [
  'created',
  'edited',
  'rescheduled',
  'done',
  'archived',
  'deleted',
  'uncompleted',
  'date_changed',
];

/** Maior instante aceito (o limite do Date do JavaScript, ano 275760). */
const MAX_TIMESTAMP = 8_640_000_000_000_000;

/** Quantos erros a validação junta antes de parar (o resto vira "e mais N"). */
const MAX_ERRORS = 10;

// ---------- Tipos do arquivo ----------

export interface BackupTask {
  id: string;
  title: string;
  kind: TaskKind;
  /** Prazo final; nulo = tarefa sem data. */
  dueAt: number | null;
  plannedAt: number | null;
  status: TaskStatus;
  doneAt: number | null;
  archivedAt: number | null;
  archiveReason: string | null;
  reschedules: number;
  createdAt: number;
  projectId: string;
  sectionId: string | null;
  parentId: string | null;
  priority: Priority;
  recurrenceId: string | null;
  sortOrder: number;
  /** Formato 6 em diante; ausente nos anteriores = sem descrição. */
  description: string | null;
  durationMin: number | null;
  /** Formato 7 em diante; ausente nos anteriores = sem lembrete próprio. */
  reminderOffsetMin: number | null;
}

/** Etiqueta aplicada a uma tarefa. */
export interface BackupTaskLabel {
  taskId: string;
  labelId: string;
}

export interface BackupTaskEvent {
  id: string;
  taskId: string;
  type: TaskEventType;
  at: number;
  /** Texto JSON, como está no banco (ou null). */
  meta: string | null;
}

/** Contrato com os alvos como listas (no banco eles ficam em texto JSON). */
export type BackupContract = Contract;

/** Categoria de um app (tabela app_categories, ADR 0015). */
export interface BackupAppCategory {
  package: string;
  /** Inteiro de ApplicationInfo.category, ou null se o app não declarou. */
  androidCategory: number | null;
  /** Correção à mão, ou null pra valer a do Android. */
  manualCategory: AppCategory | null;
}

export interface BackupGuardEvent {
  id: string;
  type: string;
  at: number;
  meta: string | null;
}

export interface BackupUsageDay {
  /** Dia local, AAAA-MM-DD. */
  day: string;
  package: string;
  foregroundMs: number;
  opens: number;
  blockedOpens: number;
}

/** Dívida por ausência já cobrada (ADR 0007): sem ela, o import recriaria a dívida. */
export interface BackupAbsenceDebt {
  /** `causa:início`, a chave do intervalo. */
  id: string;
  taskId: string;
  cause: string;
  startedAt: number;
  endedAt: number;
  chargedMs: number;
  createdAt: number;
}

export interface BackupData {
  /** Opcionais no arquivo (formatos 1 e 2 não têm); ausentes viram lista vazia. */
  projects: Project[];
  sections: Section[];
  labels: Label[];
  taskLabels: BackupTaskLabel[];
  tasks: BackupTask[];
  taskEvents: BackupTaskEvent[];
  contracts: BackupContract[];
  guardEvents: BackupGuardEvent[];
  usageDaily: BackupUsageDay[];
  /** Opcional no arquivo (backups antigos não têm); ausente vira lista vazia. */
  absenceDebts: BackupAbsenceDebt[];
  /** Opcional no arquivo (formatos 1 a 3 não têm); ausente vira lista vazia. */
  appCategories: BackupAppCategory[];
  /** Chave e valor da tabela settings, sem as chaves do aparelho. */
  settings: Record<string, string>;
}

export interface BackupFile extends BackupData {
  app: typeof BACKUP_APP_ID;
  formatVersion: typeof BACKUP_FORMAT_VERSION;
  /** Quando o backup foi gerado (epoch ms). */
  exportedAt: number;
}

export type ValidationResult = { ok: true; value: BackupFile } | { ok: false; errors: string[] };

// ---------- Montar e serializar ----------

/** Monta o arquivo a partir do que foi lido do banco. Tira as chaves do aparelho. */
export function buildBackup(data: BackupData, exportedAt: number): BackupFile {
  const settings: Record<string, string> = {};
  for (const key of Object.keys(data.settings).sort()) {
    if (!DEVICE_LOCAL_SETTING_KEYS.includes(key)) settings[key] = data.settings[key];
  }
  return {
    app: BACKUP_APP_ID,
    formatVersion: BACKUP_FORMAT_VERSION,
    exportedAt,
    projects: data.projects,
    sections: data.sections,
    labels: data.labels,
    taskLabels: data.taskLabels,
    tasks: data.tasks,
    taskEvents: data.taskEvents,
    contracts: data.contracts,
    guardEvents: data.guardEvents,
    usageDaily: data.usageDaily,
    absenceDebts: data.absenceDebts,
    appCategories: data.appCategories,
    settings,
  };
}

/** JSON indentado: o arquivo é pequeno e fica legível se alguém abrir. */
export function serializeBackup(backup: BackupFile): string {
  return JSON.stringify(backup, null, 2);
}

function pad(n: number, width = 2): string {
  return String(n).padStart(width, '0');
}

/**
 * Nome do arquivo com a data e a hora locais: divida-backup-2026-12-17-1530.json.
 * `utcOffsetMinutes` é o fuso (Brasília = -180), passado por quem chama.
 */
export function backupFileName(at: number, utcOffsetMinutes: number): string {
  const d = new Date(at + utcOffsetMinutes * 60_000);
  const date = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  const time = `${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}`;
  return `divida-backup-${date}-${time}.json`;
}

// ---------- Regra do import ----------

/** Quanto já existe no banco, nas tabelas que contam pra regra do import. */
export interface ExistingCounts {
  tasks: number;
  taskEvents: number;
  contracts: number;
}

/**
 * O import não pode servir pra burlar as regras (trocar tarefas atrasadas por
 * concluídas, afrouxar o contrato antes da hora). Por isso só vale com o banco
 * vazio: restaurar num aparelho novo ou depois de reinstalar.
 */
export function checkImportAllowed(existing: ExistingCounts): Result {
  const { tasks, taskEvents, contracts } = existing;
  if (tasks === 0 && taskEvents === 0 && contracts === 0) return { ok: true, value: undefined };
  const parts: string[] = [];
  if (tasks > 0) parts.push(tasks === 1 ? '1 tarefa' : `${tasks} tarefas`);
  else if (taskEvents > 0) parts.push('histórico de tarefas');
  if (contracts > 0) parts.push('contrato assinado');
  return {
    ok: false,
    error:
      `Este aparelho já tem dados (${parts.join(' e ')}). O backup só pode ser importado ` +
      'com o app vazio, num aparelho novo ou depois de reinstalar: importar por cima ' +
      'serviria pra apagar dívidas e afrouxar o contrato.',
  };
}

// ---------- Validação ----------

class Collector {
  readonly errors: string[] = [];
  private extra = 0;

  add(message: string): void {
    if (this.errors.length < MAX_ERRORS) this.errors.push(message);
    else this.extra += 1;
  }

  get failed(): boolean {
    return this.errors.length > 0;
  }

  result(): string[] {
    if (this.extra === 0) return [...this.errors];
    const more = this.extra === 1 ? 'mais 1 problema' : `mais ${this.extra} problemas`;
    return [...this.errors, `… e ${more}.`];
  }
}

type Obj = Record<string, unknown>;

function isObject(value: unknown): value is Obj {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function describe(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'lista';
  if (typeof value === 'string') return 'texto';
  if (typeof value === 'number') return 'número';
  if (typeof value === 'boolean') return 'verdadeiro/falso';
  if (typeof value === 'object') return 'objeto';
  return typeof value;
}

/** Leitor de um objeto do arquivo: confere cada campo e junta os erros com o caminho. */
class FieldReader {
  constructor(
    private readonly obj: Obj,
    private readonly where: string,
    private readonly out: Collector,
  ) {}

  private fail(field: string, message: string): undefined {
    this.out.add(`${this.where}: campo "${field}" ${message}.`);
    return undefined;
  }

  /** Recusa campos que o formato não conhece (erro de digitação ou arquivo de outro app). */
  onlyKnown(fields: readonly string[]): void {
    for (const key of Object.keys(this.obj)) {
      if (!fields.includes(key)) this.out.add(`${this.where}: campo desconhecido "${key}".`);
    }
  }

  string(field: string, { allowEmpty = false } = {}): string | undefined {
    const v = this.obj[field];
    if (!(field in this.obj)) return this.fail(field, 'está faltando');
    if (typeof v !== 'string') return this.fail(field, `deveria ser texto, veio ${describe(v)}`);
    if (!allowEmpty && v.trim() === '') return this.fail(field, 'está vazio');
    return v;
  }

  stringOrNull(field: string): string | null | undefined {
    const v = this.obj[field];
    if (!(field in this.obj)) return this.fail(field, 'está faltando');
    if (v === null) return null;
    if (typeof v !== 'string') {
      return this.fail(field, `deveria ser texto ou null, veio ${describe(v)}`);
    }
    return v;
  }

  /** Inteiro dentro de [min, max]. */
  int(field: string, min: number, max: number): number | undefined {
    const v = this.obj[field];
    if (!(field in this.obj)) return this.fail(field, 'está faltando');
    if (typeof v !== 'number' || !Number.isInteger(v)) {
      return this.fail(field, `deveria ser número inteiro, veio ${describe(v)}`);
    }
    if (v < min || v > max) return this.fail(field, `fora do intervalo (${v})`);
    return v;
  }

  timestamp(field: string): number | undefined {
    return this.int(field, 0, MAX_TIMESTAMP);
  }

  timestampOrNull(field: string): number | null | undefined {
    if (field in this.obj && this.obj[field] === null) return null;
    return this.timestamp(field);
  }

  oneOf<T extends string>(field: string, options: readonly T[]): T | undefined {
    const v = this.string(field);
    if (v === undefined) return undefined;
    if (!(options as readonly string[]).includes(v)) {
      return this.fail(field, `tem valor inválido "${v}" (aceitos: ${options.join(', ')})`);
    }
    return v as T;
  }

  /** Inteiro opcional: ausente vira `fallback`. */
  optionalInt(field: string, min: number, max: number, fallback: number): number | undefined {
    return field in this.obj ? this.int(field, min, max) : fallback;
  }

  /** Inteiro ou null opcional: ausente vira null. */
  optionalIntOrNull(field: string, min: number, max: number): number | null | undefined {
    if (!(field in this.obj) || this.obj[field] === null) return null;
    return this.int(field, min, max);
  }

  /** Texto ou null opcional: ausente vira null. */
  optionalStringOrNull(field: string): string | null | undefined {
    return field in this.obj ? this.stringOrNull(field) : null;
  }

  /** Timestamp ou null opcional: ausente vira `fallback`. */
  optionalTimestampOrNull(field: string, fallback: number | null): number | null | undefined {
    return field in this.obj ? this.timestampOrNull(field) : fallback;
  }

  boolean(field: string): boolean | undefined {
    const v = this.obj[field];
    if (!(field in this.obj)) return this.fail(field, 'está faltando');
    if (typeof v !== 'boolean') {
      return this.fail(field, `deveria ser verdadeiro/falso, veio ${describe(v)}`);
    }
    return v;
  }

  color(field: string): string | undefined {
    const v = this.string(field);
    if (v === undefined) return undefined;
    if (!isValidColor(v)) return this.fail(field, `deveria ser uma cor #RRGGBB, veio "${v}"`);
    return v;
  }

  /** Campo presente no objeto? */
  has(field: string): boolean {
    return field in this.obj;
  }

  /** Regras por app do contrato (formato de 18/12/2026 em diante). */
  rules(field: string): AppRule[] | undefined {
    if (!(field in this.obj)) return this.fail(field, 'está faltando');
    const rules = parseRules(this.obj[field]);
    if (rules === null) return this.fail(field, 'tem regra inválida, repetida ou de app protegido');
    return rules;
  }

  /** Regras por categoria do contrato (formato 4); ausente vira lista vazia. */
  categoryRules(field: string): CategoryRule[] | undefined {
    if (!(field in this.obj)) return [];
    const parsed = categoryRulesSchema.safeParse(this.obj[field]);
    const normalized = parsed.success ? normalizeCategoryRules(parsed.data) : null;
    if (!normalized?.ok) return this.fail(field, 'tem regra por categoria inválida ou repetida');
    return normalized.value;
  }

  /** Limites de tempo do contrato (formato 5); ausente vira lista vazia. */
  timeLimits(field: string): TimeLimitRule[] | undefined {
    if (!(field in this.obj)) return [];
    const parsed = timeLimitsSchema.safeParse(this.obj[field]);
    const normalized = parsed.success ? normalizeTimeLimits(parsed.data) : null;
    if (!normalized?.ok) return this.fail(field, 'tem limite de tempo inválido ou repetido');
    return normalized.value;
  }

  /** Lista de valores conhecidos, sem repetidos. */
  listOf<T extends string>(field: string, options: readonly T[]): T[] | undefined {
    const v = this.obj[field];
    if (!(field in this.obj)) return this.fail(field, 'está faltando');
    if (!Array.isArray(v)) return this.fail(field, `deveria ser lista, veio ${describe(v)}`);
    const out: T[] = [];
    for (const item of v) {
      if (typeof item !== 'string' || !(options as readonly string[]).includes(item)) {
        return this.fail(
          field,
          `tem valor inválido ${JSON.stringify(item)} (aceitos: ${options.join(', ')})`,
        );
      }
      if (out.includes(item as T)) {
        return this.fail(field, `tem valor repetido "${item}"`);
      }
      out.push(item as T);
    }
    return out;
  }
}

/** Confere que `value` é lista e chama `each` em cada objeto. */
function readList<T>(
  root: Obj,
  field: string,
  label: string,
  out: Collector,
  each: (reader: FieldReader, obj: Obj, where: string) => T | undefined,
): T[] {
  if (!(field in root)) {
    out.add(`Campo "${field}" está faltando.`);
    return [];
  }
  const value = root[field];
  if (!Array.isArray(value)) {
    out.add(`Campo "${field}" deveria ser lista, veio ${describe(value)}.`);
    return [];
  }
  const items: T[] = [];
  value.forEach((item, i) => {
    const where = `${label} ${i + 1}`;
    if (!isObject(item)) {
      out.add(`${where}: deveria ser objeto, veio ${describe(item)}.`);
      return;
    }
    const parsed = each(new FieldReader(item, where, out), item, where);
    if (parsed !== undefined) items.push(parsed);
  });
  return items;
}

/** Todos os campos lidos? (undefined = campo com erro, já registrado.) */
function complete<T extends Obj>(
  fields: T,
): fields is { [K in keyof T]: Exclude<T[K], undefined> } {
  return Object.values(fields).every((v) => v !== undefined);
}

const TASK_FIELDS = [
  'id',
  'title',
  'kind',
  'dueAt',
  'status',
  'doneAt',
  'archivedAt',
  'archiveReason',
  'reschedules',
  'createdAt',
  // Formato 3 em diante (ausentes nos formatos 1 e 2).
  'plannedAt',
  'projectId',
  'sectionId',
  'parentId',
  'priority',
  'recurrenceId',
  'sortOrder',
  // Formato 6 em diante.
  'description',
  'durationMin',
  // Formato 7 em diante.
  'reminderOffsetMin',
] as const;

function readTask(r: FieldReader, out: Collector, where: string): BackupTask | undefined {
  r.onlyKnown(TASK_FIELDS);
  const task = {
    id: r.string('id'),
    title: r.string('title'),
    kind: r.oneOf('kind', TASK_KINDS),
    dueAt: r.timestampOrNull('dueAt'),
    status: r.oneOf('status', TASK_STATUSES),
    doneAt: r.timestampOrNull('doneAt'),
    archivedAt: r.timestampOrNull('archivedAt'),
    archiveReason: r.stringOrNull('archiveReason'),
    reschedules: r.int('reschedules', 0, 1_000),
    createdAt: r.timestamp('createdAt'),
    // Backup antigo: a data planejada nasce igual ao prazo (como na migração).
    plannedAt: undefined as number | null | undefined,
    projectId: r.has('projectId') ? r.string('projectId') : INBOX_PROJECT_ID,
    sectionId: r.optionalStringOrNull('sectionId'),
    parentId: r.optionalStringOrNull('parentId'),
    priority: r.optionalInt('priority', 1, 4, DEFAULT_PRIORITY) as Priority | undefined,
    recurrenceId: r.optionalStringOrNull('recurrenceId'),
    sortOrder: r.optionalInt('sortOrder', 0, MAX_TIMESTAMP, 0),
    description: r.optionalStringOrNull('description'),
    durationMin: r.optionalIntOrNull('durationMin', 1, 1440),
    reminderOffsetMin: r.optionalIntOrNull('reminderOffsetMin', 0, 10_080),
  };
  task.plannedAt = r.optionalTimestampOrNull('plannedAt', task.dueAt ?? null);
  if (!complete(task)) return undefined;
  if (task.parentId === task.id) {
    out.add(`${where} ("${task.title}"): é passo dela mesma.`);
    return undefined;
  }

  // Coerência do status com as datas (o que os casos de uso sempre gravam juntos).
  const bad = (msg: string) => out.add(`${where} ("${task.title}"): ${msg}.`);
  if (task.status === 'open' && (task.doneAt !== null || task.archivedAt !== null)) {
    bad('está aberta mas tem data de conclusão ou de arquivamento');
    return undefined;
  }
  if (task.status === 'done' && (task.doneAt === null || task.archivedAt !== null)) {
    bad('está concluída mas sem data de conclusão (ou com data de arquivamento)');
    return undefined;
  }
  if (task.status === 'archived') {
    if (task.archivedAt === null || task.doneAt !== null) {
      bad('está arquivada mas sem data de arquivamento (ou com data de conclusão)');
      return undefined;
    }
    if (task.archiveReason === null || task.archiveReason.trim() === '') {
      bad('está arquivada sem justificativa');
      return undefined;
    }
  } else if (task.archiveReason !== null) {
    bad('tem justificativa de arquivamento mas não está arquivada');
    return undefined;
  }
  return task;
}

const TASK_EVENT_FIELDS = ['id', 'taskId', 'type', 'at', 'meta'] as const;

function readTaskEvent(r: FieldReader, out: Collector, where: string): BackupTaskEvent | undefined {
  r.onlyKnown(TASK_EVENT_FIELDS);
  const event = {
    id: r.string('id'),
    taskId: r.string('taskId'),
    type: r.oneOf('type', TASK_EVENT_TYPES),
    at: r.timestamp('at'),
    meta: r.stringOrNull('meta'),
  };
  if (!complete(event)) return undefined;
  if (event.meta !== null) {
    try {
      JSON.parse(event.meta);
    } catch {
      out.add(`${where}: campo "meta" não é um JSON válido.`);
      return undefined;
    }
  }
  return event;
}

// Backup antigo traz `apps` e `content`; o novo traz `rules`.
const CONTRACT_FIELDS = [
  'id',
  'rules',
  'categoryRules',
  'timeLimits',
  'apps',
  'content',
  'effectiveAt',
  'lockedUntil',
  'createdAt',
] as const;

function readContract(r: FieldReader, out: Collector, where: string): BackupContract | undefined {
  r.onlyKnown(CONTRACT_FIELDS);
  let rules: AppRule[] | undefined;
  if (r.has('rules') || !(r.has('apps') || r.has('content'))) {
    rules = r.rules('rules');
  } else {
    const apps = r.listOf<AppTarget>('apps', ALL_APP_TARGETS);
    const content = r.listOf<ContentTarget>('content', ALL_CONTENT_TARGETS);
    rules = apps && content ? legacyRules(apps, content) : undefined;
  }
  const categoryRules = r.categoryRules('categoryRules');
  const timeLimits = r.timeLimits('timeLimits');
  const c = {
    id: r.string('id'),
    rules,
    categoryRules,
    timeLimits,
    effectiveAt: r.timestamp('effectiveAt'),
    lockedUntil: r.timestamp('lockedUntil'),
    createdAt: r.timestamp('createdAt'),
  };
  if (!complete(c)) return undefined;
  if (c.effectiveAt < c.createdAt) {
    out.add(`${where}: começa a valer antes de ter sido criado.`);
    return undefined;
  }
  if (c.lockedUntil < c.effectiveAt) {
    out.add(`${where}: a trava termina antes de o contrato valer.`);
    return undefined;
  }
  const { categoryRules: cr, timeLimits: tl, ...rest } = c;
  // Sem regra por categoria nem limite, o campo some (igual ao que o banco guarda).
  return {
    ...rest,
    ...(cr.length > 0 ? { categoryRules: cr } : {}),
    ...(tl.length > 0 ? { timeLimits: tl } : {}),
  };
}

const PROJECT_FIELDS = ['id', 'name', 'color', 'favorite', 'sortOrder', 'createdAt'] as const;

function readProject(r: FieldReader): Project | undefined {
  r.onlyKnown(PROJECT_FIELDS);
  const p = {
    id: r.string('id'),
    name: r.string('name'),
    color: r.color('color'),
    favorite: r.boolean('favorite'),
    sortOrder: r.int('sortOrder', 0, MAX_TIMESTAMP),
    createdAt: r.timestamp('createdAt'),
  };
  return complete(p) ? p : undefined;
}

const SECTION_FIELDS = ['id', 'projectId', 'name', 'sortOrder', 'createdAt'] as const;

function readSection(r: FieldReader): Section | undefined {
  r.onlyKnown(SECTION_FIELDS);
  const s = {
    id: r.string('id'),
    projectId: r.string('projectId'),
    name: r.string('name'),
    sortOrder: r.int('sortOrder', 0, MAX_TIMESTAMP),
    createdAt: r.timestamp('createdAt'),
  };
  return complete(s) ? s : undefined;
}

const LABEL_FIELDS = ['id', 'name', 'color', 'createdAt'] as const;

function readLabel(r: FieldReader): Label | undefined {
  r.onlyKnown(LABEL_FIELDS);
  const l = {
    id: r.string('id'),
    name: r.string('name'),
    color: r.color('color'),
    createdAt: r.timestamp('createdAt'),
  };
  return complete(l) ? l : undefined;
}

const TASK_LABEL_FIELDS = ['taskId', 'labelId'] as const;

function readTaskLabel(r: FieldReader): BackupTaskLabel | undefined {
  r.onlyKnown(TASK_LABEL_FIELDS);
  const t = { taskId: r.string('taskId'), labelId: r.string('labelId') };
  return complete(t) ? t : undefined;
}

const GUARD_EVENT_FIELDS = ['id', 'type', 'at', 'meta'] as const;

function readGuardEvent(r: FieldReader): BackupGuardEvent | undefined {
  r.onlyKnown(GUARD_EVENT_FIELDS);
  const e = {
    id: r.string('id'),
    type: r.string('type'),
    at: r.timestamp('at'),
    meta: r.stringOrNull('meta'),
  };
  return complete(e) ? e : undefined;
}

const USAGE_FIELDS = ['day', 'package', 'foregroundMs', 'opens', 'blockedOpens'] as const;
const DAY_PATTERN = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const MAX_COUNTER = Number.MAX_SAFE_INTEGER;

function readUsageDay(r: FieldReader, out: Collector, where: string): BackupUsageDay | undefined {
  r.onlyKnown(USAGE_FIELDS);
  const u = {
    day: r.string('day'),
    package: r.string('package'),
    foregroundMs: r.int('foregroundMs', 0, MAX_COUNTER),
    opens: r.int('opens', 0, MAX_COUNTER),
    blockedOpens: r.int('blockedOpens', 0, MAX_COUNTER),
  };
  if (!complete(u)) return undefined;
  if (!DAY_PATTERN.test(u.day)) {
    out.add(`${where}: campo "day" deveria ser uma data AAAA-MM-DD, veio "${u.day}".`);
    return undefined;
  }
  return u;
}

const APP_CATEGORY_FIELDS = ['package', 'androidCategory', 'manualCategory'] as const;

function readAppCategory(
  r: FieldReader,
  out: Collector,
  where: string,
): BackupAppCategory | undefined {
  r.onlyKnown(APP_CATEGORY_FIELDS);
  const a = {
    package: r.string('package'),
    androidCategory: r.optionalIntOrNull('androidCategory', -1, 1000),
    manualCategory: r.optionalStringOrNull('manualCategory'),
  };
  if (!complete(a)) return undefined;
  if (a.manualCategory !== null && !isCategory(a.manualCategory)) {
    out.add(`${where}: campo "manualCategory" tem categoria inválida "${a.manualCategory}".`);
    return undefined;
  }
  return {
    package: a.package,
    androidCategory: a.androidCategory !== null && a.androidCategory < 0 ? null : a.androidCategory,
    manualCategory: a.manualCategory as AppCategory | null,
  };
}

const ABSENCE_FIELDS = [
  'id',
  'taskId',
  'cause',
  'startedAt',
  'endedAt',
  'chargedMs',
  'createdAt',
] as const;

function readAbsenceDebt(
  r: FieldReader,
  out: Collector,
  where: string,
): BackupAbsenceDebt | undefined {
  r.onlyKnown(ABSENCE_FIELDS);
  const a = {
    id: r.string('id'),
    taskId: r.string('taskId'),
    cause: r.string('cause'),
    startedAt: r.timestamp('startedAt'),
    endedAt: r.timestamp('endedAt'),
    chargedMs: r.int('chargedMs', 0, MAX_COUNTER),
    createdAt: r.timestamp('createdAt'),
  };
  if (!complete(a)) return undefined;
  if (a.endedAt < a.startedAt) {
    out.add(`${where}: termina antes de começar.`);
    return undefined;
  }
  return a;
}

function readSettings(root: Obj, out: Collector): Record<string, string> {
  if (!('settings' in root)) {
    out.add('Campo "settings" está faltando.');
    return {};
  }
  const value = root.settings;
  if (!isObject(value)) {
    out.add(`Campo "settings" deveria ser objeto, veio ${describe(value)}.`);
    return {};
  }
  const settings: Record<string, string> = {};
  for (const [key, v] of Object.entries(value)) {
    if (key.trim() === '') {
      out.add('Ajuste com chave vazia.');
      continue;
    }
    if (typeof v !== 'string') {
      out.add(`Ajuste "${key}": deveria ser texto, veio ${describe(v)}.`);
      continue;
    }
    if (!DEVICE_LOCAL_SETTING_KEYS.includes(key)) settings[key] = v;
  }
  return settings;
}

/** Ids repetidos numa lista viram erro (o banco recusaria na gravação). */
function checkUnique<T>(items: T[], key: (t: T) => string, label: string, out: Collector): void {
  const seen = new Set<string>();
  for (const item of items) {
    const k = key(item);
    if (seen.has(k)) out.add(`${label} repetido: "${k}".`);
    seen.add(k);
  }
}

const ROOT_FIELDS = [
  'app',
  'formatVersion',
  'exportedAt',
  'projects',
  'sections',
  'labels',
  'taskLabels',
  'tasks',
  'taskEvents',
  'contracts',
  'guardEvents',
  'usageDaily',
  'absenceDebts',
  'appCategories',
  'settings',
] as const;

/**
 * Confere o arquivo inteiro: identificação do app, versão do formato, tipos e
 * campos de cada linha, coerência entre tabelas (evento aponta pra tarefa que
 * existe) e ids repetidos. Erros em português, com o caminho do problema.
 */
export function validateBackup(input: unknown): ValidationResult {
  if (!isObject(input)) {
    return { ok: false, errors: [`O backup deveria ser um objeto JSON, veio ${describe(input)}.`] };
  }
  if (input.app !== BACKUP_APP_ID) {
    return { ok: false, errors: ['Este arquivo não é um backup do Dívida.'] };
  }
  const version = input.formatVersion;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    return { ok: false, errors: ['Versão do formato do backup inválida ou ausente.'] };
  }
  if (version > BACKUP_FORMAT_VERSION) {
    return {
      ok: false,
      errors: [
        `Este backup foi feito numa versão mais nova do Dívida (formato ${version}). ` +
          'Atualize o app antes de importar.',
      ],
    };
  }

  const out = new Collector();
  const root = new FieldReader(input, 'Backup', out);
  root.onlyKnown(ROOT_FIELDS);
  const exportedAt = root.timestamp('exportedAt');

  // Campos do formato 3: backup antigo (1 e 2) não tem e continua válido.
  const optionalList = <T>(
    field: string,
    label: string,
    each: (r: FieldReader) => T | undefined,
  ): T[] => (field in input ? readList(input, field, label, out, (r) => each(r)) : []);
  const projects = optionalList('projects', 'Projeto', readProject);
  const sections = optionalList('sections', 'Seção', readSection);
  const labels = optionalList('labels', 'Etiqueta', readLabel);
  const taskLabels = optionalList('taskLabels', 'Etiqueta de tarefa', readTaskLabel);

  const tasks = readList(input, 'tasks', 'Tarefa', out, (r, _o, where) => readTask(r, out, where));
  const taskEvents = readList(input, 'taskEvents', 'Evento de tarefa', out, (r, _o, where) =>
    readTaskEvent(r, out, where),
  );
  const contracts = readList(input, 'contracts', 'Contrato', out, (r, _o, where) =>
    readContract(r, out, where),
  );
  const guardEvents = readList(input, 'guardEvents', 'Evento de guarda', out, (r) =>
    readGuardEvent(r),
  );
  const usageDaily = readList(input, 'usageDaily', 'Uso diário', out, (r, _o, where) =>
    readUsageDay(r, out, where),
  );
  // Campo novo: backup sem ele (feito antes da dívida por ausência) continua válido.
  const absenceDebts =
    'absenceDebts' in input
      ? readList(input, 'absenceDebts', 'Dívida por ausência', out, (r, _o, where) =>
          readAbsenceDebt(r, out, where),
        )
      : [];
  // Campo do formato 4: backup mais antigo não tem e continua válido.
  const appCategories =
    'appCategories' in input
      ? readList(input, 'appCategories', 'Categoria de app', out, (r, _o, where) =>
          readAppCategory(r, out, where),
        )
      : [];
  const settings = readSettings(input, out);

  checkUnique(appCategories, (a) => a.package, 'Categoria de app', out);
  checkUnique(tasks, (t) => t.id, 'Id de tarefa', out);
  checkUnique(taskEvents, (e) => e.id, 'Id de evento de tarefa', out);
  checkUnique(contracts, (c) => c.id, 'Id de contrato', out);
  checkUnique(guardEvents, (e) => e.id, 'Id de evento de guarda', out);
  checkUnique(usageDaily, (u) => `${u.day} ${u.package}`, 'Uso diário', out);

  checkUnique(absenceDebts, (a) => a.id, 'Id de dívida por ausência', out);
  checkUnique(projects, (p) => p.id, 'Id de projeto', out);
  checkUnique(sections, (s) => s.id, 'Id de seção', out);
  checkUnique(labels, (l) => l.id, 'Id de etiqueta', out);
  checkUnique(taskLabels, (t) => `${t.taskId} ${t.labelId}`, 'Etiqueta de tarefa', out);

  // A Entrada sempre existe no aparelho: se o arquivo não a traz, vale a que já está lá.
  const projectIds = new Set([INBOX_PROJECT_ID, ...projects.map((p) => p.id)]);
  const sectionById = new Map(sections.map((s) => [s.id, s]));
  const labelIds = new Set(labels.map((l) => l.id));
  for (const section of sections) {
    if (!projectIds.has(section.projectId)) {
      out.add(`Seção "${section.name}" aponta pra projeto que não está no backup.`);
    }
  }
  const taskIds = new Set(tasks.map((t) => t.id));
  const parentOf = new Map(tasks.map((t) => [t.id, t.parentId]));
  for (const task of tasks) {
    if (!projectIds.has(task.projectId)) {
      out.add(`Tarefa "${task.title}" aponta pra projeto que não está no backup.`);
    }
    if (task.sectionId !== null && sectionById.get(task.sectionId)?.projectId !== task.projectId) {
      out.add(`Tarefa "${task.title}" aponta pra seção que não é do projeto dela.`);
    }
    if (task.parentId !== null) {
      if (!taskIds.has(task.parentId)) {
        out.add(`Tarefa "${task.title}" é passo de uma tarefa que não está no backup.`);
      } else {
        // Ciclo de pais (A é pai de B, B é pai de A) deixaria as duas sem cobrar.
        const seen = new Set<string>([task.id]);
        for (let p = parentOf.get(task.id); p != null; p = parentOf.get(p)) {
          if (seen.has(p)) {
            out.add(`Tarefa "${task.title}" está num ciclo de passos.`);
            break;
          }
          seen.add(p);
        }
      }
    }
  }
  for (const tl of taskLabels) {
    if (!taskIds.has(tl.taskId) || !labelIds.has(tl.labelId)) {
      out.add('Etiqueta de tarefa aponta pra tarefa ou etiqueta que não está no backup.');
      break;
    }
  }

  for (const debt of absenceDebts) {
    if (!taskIds.has(debt.taskId)) {
      out.add(`Dívida por ausência "${debt.id}" aponta pra tarefa que não está no backup.`);
    }
  }
  for (const event of taskEvents) {
    if (!taskIds.has(event.taskId)) {
      out.add(`Evento de tarefa "${event.id}" aponta pra tarefa que não está no backup.`);
    }
  }

  if (out.failed || exportedAt === undefined) return { ok: false, errors: out.result() };
  return {
    ok: true,
    value: {
      app: BACKUP_APP_ID,
      formatVersion: BACKUP_FORMAT_VERSION,
      exportedAt,
      projects,
      sections,
      labels,
      taskLabels,
      tasks,
      taskEvents,
      contracts,
      guardEvents,
      usageDaily,
      absenceDebts,
      appCategories,
      settings,
    },
  };
}

/** Lê o texto colado ou do arquivo e valida. */
export function parseBackup(text: string): ValidationResult {
  // Tira o BOM e espaços que vêm junto ao copiar.
  const trimmed = text.replace(/^﻿/, '').trim();
  if (trimmed === '')
    return { ok: false, errors: ['Cole o conteúdo do backup antes de importar.'] };
  let data: unknown;
  try {
    data = JSON.parse(trimmed);
  } catch {
    return {
      ok: false,
      errors: ['O texto não é um JSON válido. Confira se copiou o backup inteiro.'],
    };
  }
  return validateBackup(data);
}

/** Resumo pra tela ("3 tarefas, 1 contrato..."). */
export function summarizeBackup(data: Pick<BackupData, 'tasks' | 'contracts'>): string {
  // (Projetos, seções e etiquetas entram junto, mas o resumo fala só do que pesa: tarefas e contratos.)
  const t = data.tasks.length;
  const c = data.contracts.length;
  const tasks = t === 1 ? '1 tarefa' : `${t} tarefas`;
  const contracts = c === 1 ? '1 contrato' : `${c} contratos`;
  return `${tasks} e ${contracts}`;
}
