// Acesso ao banco do backup: lê todas as tabelas e grava o backup inteiro numa
// transação só. Quem decide se pode importar é o caso de uso (com checkImportAllowed);
// aqui a mesma conferência se repete dentro da transação, pra não haver corrida.
import { count } from 'drizzle-orm';

import { isCategory } from '@/core/rules-engine';
import { db } from '@/data/db';
import {
  absenceDebts,
  appCategories,
  contract,
  guardEvents,
  labels,
  projects,
  sections,
  settings,
  taskEvents,
  taskLabels,
  tasks,
  usageDaily,
} from '@/data/schema';
import { rowToLabel, rowToProject, rowToSection } from '@/data/organization-repo';
import { rowToTask } from '@/data/tasks-repo';
import { contractToRow, rowsToContracts } from '@/features/contract/mapping';

import {
  checkImportAllowed,
  type BackupData,
  type BackupFile,
  type BackupTaskEvent,
  type ExistingCounts,
} from './format';

/** Linhas por INSERT: fica longe do limite de variáveis do SQLite. */
const CHUNK = 50;

function chunks<T>(rows: readonly T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < rows.length; i += CHUNK) out.push(rows.slice(i, i + CHUNK));
  return out;
}

/** Erro de "banco não está vazio", lançado dentro da transação (desfaz tudo). */
export class ImportNotAllowedError extends Error {}

export async function readAllForBackup(): Promise<BackupData> {
  const [
    taskRows,
    eventRows,
    contractRows,
    guardRows,
    usageRows,
    settingRows,
    absenceRows,
    projectRows,
    sectionRows,
    labelRows,
    taskLabelRows,
    categoryRows,
  ] = await Promise.all([
    db.select().from(tasks).all(),
    db.select().from(taskEvents).all(),
    db.select().from(contract).all(),
    db.select().from(guardEvents).all(),
    db.select().from(usageDaily).all(),
    db.select().from(settings).all(),
    db.select().from(absenceDebts).all(),
    db.select().from(projects).all(),
    db.select().from(sections).all(),
    db.select().from(labels).all(),
    db.select().from(taskLabels).all(),
    db.select().from(appCategories).all(),
  ]);
  return {
    projects: projectRows.map(rowToProject),
    sections: sectionRows.map(rowToSection),
    labels: labelRows.map(rowToLabel),
    taskLabels: taskLabelRows,
    tasks: taskRows.map(rowToTask),
    // O tipo no banco é texto livre; o validador do import confere os valores.
    taskEvents: eventRows.map((e) => ({
      id: e.id,
      taskId: e.taskId,
      type: e.type as BackupTaskEvent['type'],
      at: e.at,
      meta: e.meta ?? null,
    })),
    // Linha com JSON estragado fica de fora (e vai pro log), como no resto do app.
    contracts: rowsToContracts(contractRows),
    guardEvents: guardRows.map((g) => ({ id: g.id, type: g.type, at: g.at, meta: g.meta ?? null })),
    usageDaily: usageRows,
    absenceDebts: absenceRows,
    appCategories: categoryRows.map((c) => ({
      package: c.package,
      androidCategory: c.androidCategory ?? null,
      // Valor fora das categorias conhecidas sai como null (vale a do Android).
      manualCategory: isCategory(c.manualCategory) ? c.manualCategory : null,
    })),
    settings: Object.fromEntries(settingRows.map((s) => [s.key, s.value])),
  };
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

function countIn(tx: Tx | typeof db): ExistingCounts {
  const n = (table: typeof tasks | typeof taskEvents | typeof contract) =>
    tx.select({ n: count() }).from(table).get()?.n ?? 0;
  return { tasks: n(tasks), taskEvents: n(taskEvents), contracts: n(contract) };
}

export async function countExisting(): Promise<ExistingCounts> {
  return countIn(db);
}

/**
 * Grava o backup inteiro numa transação. Se o banco não estiver vazio, lança
 * ImportNotAllowedError e nada é gravado. Ajustes do backup substituem os do
 * aparelho; eventos de guarda com id que já existe ficam como estão (o aparelho
 * novo pode já ter registrado alguns).
 */
export async function writeBackup(
  backup: BackupFile,
  importEvent: { id: string; at: number },
): Promise<void> {
  db.transaction((tx) => {
    const allowed = checkImportAllowed(countIn(tx));
    if (!allowed.ok) throw new ImportNotAllowedError(allowed.error);

    // A Entrada já existe no aparelho: o arquivo atualiza nome, cor e favorito dela.
    for (const project of backup.projects) {
      const { id, ...fields } = project;
      tx.insert(projects)
        .values(project)
        .onConflictDoUpdate({ target: projects.id, set: fields })
        .run();
    }
    for (const rows of chunks(backup.sections)) tx.insert(sections).values(rows).run();
    for (const rows of chunks(backup.labels)) tx.insert(labels).values(rows).run();
    for (const rows of chunks(backup.tasks)) tx.insert(tasks).values(rows).run();
    for (const rows of chunks(backup.taskLabels)) tx.insert(taskLabels).values(rows).run();
    for (const rows of chunks(backup.taskEvents)) tx.insert(taskEvents).values(rows).run();
    for (const rows of chunks(backup.contracts.map(contractToRow))) {
      tx.insert(contract).values(rows).run();
    }
    for (const rows of chunks(backup.guardEvents)) {
      tx.insert(guardEvents).values(rows).onConflictDoNothing().run();
    }
    // usage_daily não tem chave; num aparelho recém-instalado ela está vazia.
    for (const rows of chunks(backup.usageDaily)) tx.insert(usageDaily).values(rows).run();
    for (const rows of chunks(backup.appCategories)) {
      tx.insert(appCategories).values(rows).onConflictDoNothing().run();
    }
    // Depois das tarefas (chave estrangeira task_id).
    for (const rows of chunks(backup.absenceDebts)) tx.insert(absenceDebts).values(rows).run();
    for (const [key, value] of Object.entries(backup.settings)) {
      tx.insert(settings)
        .values({ key, value })
        .onConflictDoUpdate({ target: settings.key, set: { value } })
        .run();
    }

    // Detectar e registrar (PROJETO.md, 3.5): o import fica no log de guarda.
    tx.insert(guardEvents)
      .values({
        id: importEvent.id,
        type: 'backup_imported',
        at: importEvent.at,
        meta: JSON.stringify({
          exportedAt: backup.exportedAt,
          formatVersion: backup.formatVersion,
          tasks: backup.tasks.length,
          contracts: backup.contracts.length,
        }),
      })
      .run();
  });
}
