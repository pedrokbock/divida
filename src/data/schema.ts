// Schema do SQLite local (PROJETO.md, seção 4.4). Só o JS acessa o banco; o Kotlin lê o snapshot.
import { integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const tasks = sqliteTable('tasks', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  /** 'end_of_day' (vence 23h59) ou 'timed' (vence na hora marcada). */
  kind: text('kind', { enum: ['end_of_day', 'timed'] }).notNull(),
  /** Prazo final: a dívida nasce dele. Nulo = tarefa sem data (não cobra). */
  dueAt: integer('due_at'),
  /** Data planejada: só organiza a semana, nunca gera dívida. */
  plannedAt: integer('planned_at'),
  status: text('status', { enum: ['open', 'done', 'archived'] })
    .notNull()
    .default('open'),
  doneAt: integer('done_at'),
  archivedAt: integer('archived_at'),
  archiveReason: text('archive_reason'),
  reschedules: integer('reschedules').notNull().default(0),
  createdAt: integer('created_at').notNull(),
  /** Projeto da tarefa ('inbox' = Entrada). Sem chave estrangeira: a integridade é do repositório. */
  projectId: text('project_id').notNull().default('inbox'),
  sectionId: text('section_id'),
  /** Sub-tarefa: id da tarefa pai. */
  parentId: text('parent_id'),
  /** 1 (P1) a 4 (P4, padrão). */
  priority: integer('priority').notNull().default(4),
  /** Ocorrência de uma rotina (id da rotina). */
  recurrenceId: text('recurrence_id'),
  sortOrder: integer('sort_order').notNull().default(0),
  /** Descrição em texto simples com Markdown básico. Nulo = sem descrição. */
  description: text('description'),
  /** Duração planejada em minutos (5 a 1440). Nulo = sem duração. */
  durationMin: integer('duration_min'),
  /** Lembrete próprio: minutos antes do prazo (0 = na hora). Nulo = sem lembrete próprio. */
  reminderOffsetMin: integer('reminder_offset_min'),
});

/** Projetos. A Entrada (id 'inbox') é fixa e criada na migração e no boot. */
export const projects = sqliteTable('projects', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  color: text('color').notNull().default('#808080'),
  favorite: integer('favorite', { mode: 'boolean' }).notNull().default(false),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: integer('created_at').notNull(),
});

export const sections = sqliteTable('sections', {
  id: text('id').primaryKey(),
  projectId: text('project_id').notNull(),
  name: text('name').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: integer('created_at').notNull(),
});

export const labels = sqliteTable('labels', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  color: text('color').notNull().default('#808080'),
  createdAt: integer('created_at').notNull(),
});

/** Etiquetas da tarefa (N:N). */
export const taskLabels = sqliteTable(
  'task_labels',
  {
    taskId: text('task_id').notNull(),
    labelId: text('label_id').notNull(),
  },
  (t) => [primaryKey({ columns: [t.taskId, t.labelId] })],
);

export const taskEvents = sqliteTable('task_events', {
  id: text('id').primaryKey(),
  taskId: text('task_id')
    .notNull()
    .references(() => tasks.id),
  /** created, edited, rescheduled, done, archived, deleted, uncompleted (desfazer), date_changed */
  type: text('type').notNull(),
  at: integer('at').notNull(),
  meta: text('meta'),
});

/** Histórico de contratos: vale o mais recente com effective_at <= agora (ver rules-engine). */
export const contract = sqliteTable('contract', {
  id: text('id').primaryKey(),
  /** Formato antigo (antes de 18/12/2026): JSON de AppTarget[]. Contrato novo grava "[]". */
  appsJson: text('apps_json').notNull(),
  /** Formato antigo: JSON de ContentTarget[]. Contrato novo grava "[]". */
  contentJson: text('content_json').notNull(),
  /** JSON de AppRule[] (regras por app). Null nas linhas do formato antigo. */
  rulesJson: text('rules_json'),
  /** JSON de CategoryRule[] (ADR 0015). Null = sem regra por categoria. */
  categoryRulesJson: text('category_rules_json'),
  /** JSON de TimeLimitRule[] (ADR 0017). Null = sem limite de tempo. */
  timeLimitsJson: text('time_limits_json'),
  effectiveAt: integer('effective_at').notNull(),
  lockedUntil: integer('locked_until').notNull(),
  createdAt: integer('created_at').notNull(),
});

export const guardEvents = sqliteTable('guard_events', {
  id: text('id').primaryKey(),
  type: text('type').notNull(),
  at: integer('at').notNull(),
  meta: text('meta'),
});

export const usageDaily = sqliteTable('usage_daily', {
  day: text('day').notNull(),
  package: text('package').notNull(),
  foregroundMs: integer('foreground_ms').notNull().default(0),
  opens: integer('opens').notNull().default(0),
  blockedOpens: integer('blocked_opens').notNull().default(0),
});

export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});

/**
 * Dívidas por ausência já criadas (ADR 0007). A chave `${causa}:${início}` e o
 * período [started_at, ended_at] garantem que o mesmo intervalo desligado nunca
 * gere duas dívidas. A dívida em si é uma tarefa comum (task_id).
 */
export const absenceDebts = sqliteTable('absence_debts', {
  id: text('id').primaryKey(),
  taskId: text('task_id')
    .notNull()
    .references(() => tasks.id),
  cause: text('cause').notNull(),
  startedAt: integer('started_at').notNull(),
  /** Fim usado na cobrança (o instante da cobrança, se o intervalo ainda estava aberto). */
  endedAt: integer('ended_at').notNull(),
  /** Tempo cobrado (com contrato ativo e tela ligada), em ms. */
  chargedMs: integer('charged_ms').notNull(),
  createdAt: integer('created_at').notNull(),
});

/**
 * Categoria de cada app instalado (ADR 0015). `android_category` é o inteiro de
 * ApplicationInfo.category (null = o Android não disse); `manual_category` é a
 * correção do Pedro e vence. Só o JS lê e grava: o Kotlin recebe pacotes no snapshot.
 */
export const appCategories = sqliteTable('app_categories', {
  package: text('package').primaryKey(),
  androidCategory: integer('android_category'),
  manualCategory: text('manual_category'),
});
