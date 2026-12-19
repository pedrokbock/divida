// Schema do SQLite local (PROJETO.md, seção 4.4). Só o JS acessa o banco; o Kotlin lê o snapshot.
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const tasks = sqliteTable('tasks', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  /** 'end_of_day' (vence 23h59) ou 'timed' (vence na hora marcada). */
  kind: text('kind', { enum: ['end_of_day', 'timed'] }).notNull(),
  dueAt: integer('due_at').notNull(),
  status: text('status', { enum: ['open', 'done', 'archived'] })
    .notNull()
    .default('open'),
  doneAt: integer('done_at'),
  archivedAt: integer('archived_at'),
  archiveReason: text('archive_reason'),
  reschedules: integer('reschedules').notNull().default(0),
  createdAt: integer('created_at').notNull(),
});

export const taskEvents = sqliteTable('task_events', {
  id: text('id').primaryKey(),
  taskId: text('task_id')
    .notNull()
    .references(() => tasks.id),
  /** criada, reagendada, concluída, vencida, arquivada */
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
