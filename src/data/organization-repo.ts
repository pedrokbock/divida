// Repositório de projetos, seções e etiquetas (ADR 0014). Só grava: quem decide
// se pode (nome repetido, Entrada fixa) é o caso de uso, com o rules-engine.
import { asc, eq } from 'drizzle-orm';

import {
  DEFAULT_COLOR,
  INBOX_PROJECT_ID,
  INBOX_PROJECT_NAME,
  type Label,
  type Project,
  type Section,
} from '@/core/rules-engine';

import { db } from './db';
import { labels, projects, sections, taskLabels, tasks } from './schema';

export function rowToProject(row: typeof projects.$inferSelect): Project {
  return {
    id: row.id,
    name: row.name,
    color: row.color,
    favorite: row.favorite,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt,
  };
}

export function rowToSection(row: typeof sections.$inferSelect): Section {
  return {
    id: row.id,
    projectId: row.projectId,
    name: row.name,
    sortOrder: row.sortOrder,
    createdAt: row.createdAt,
  };
}

export function rowToLabel(row: typeof labels.$inferSelect): Label {
  return { id: row.id, name: row.name, color: row.color, createdAt: row.createdAt };
}

// ---------- Consultas (também usadas pelos hooks com useLiveQuery) ----------

export const projectsQuery = () =>
  db.select().from(projects).orderBy(asc(projects.sortOrder), asc(projects.createdAt));

export const sectionsQuery = () =>
  db.select().from(sections).orderBy(asc(sections.sortOrder), asc(sections.createdAt));

export const labelsQuery = () => db.select().from(labels).orderBy(asc(labels.name));

// ---------- Entrada ----------

/**
 * Garante que a Entrada existe. A migração já cria, mas "apagar todos os dados"
 * esvazia todas as tabelas: sem isto, tarefa nova ficaria sem projeto.
 * Idempotente e barato; roda ao abrir o app e antes de criar tarefa.
 */
export async function ensureInbox(now: number): Promise<void> {
  db.insert(projects)
    .values({
      id: INBOX_PROJECT_ID,
      name: INBOX_PROJECT_NAME,
      color: DEFAULT_COLOR,
      favorite: false,
      sortOrder: 0,
      createdAt: now,
    })
    .onConflictDoNothing()
    .run();
}

// ---------- Leitura ----------

export async function findProjects(): Promise<Project[]> {
  return (await projectsQuery().all()).map(rowToProject);
}

export async function findProject(id: string): Promise<Project | null> {
  const row = await db.select().from(projects).where(eq(projects.id, id)).get();
  return row ? rowToProject(row) : null;
}

export async function findSections(projectId?: string): Promise<Section[]> {
  const rows = await sectionsQuery().all();
  return rows.map(rowToSection).filter((s) => projectId === undefined || s.projectId === projectId);
}

export async function findSection(id: string): Promise<Section | null> {
  const row = await db.select().from(sections).where(eq(sections.id, id)).get();
  return row ? rowToSection(row) : null;
}

export async function findLabels(): Promise<Label[]> {
  return (await labelsQuery().all()).map(rowToLabel);
}

export async function findLabel(id: string): Promise<Label | null> {
  const row = await db.select().from(labels).where(eq(labels.id, id)).get();
  return row ? rowToLabel(row) : null;
}

// ---------- Escrita ----------

export async function insertProject(project: Project): Promise<void> {
  db.insert(projects).values(project).run();
}

export async function updateProject(project: Project): Promise<void> {
  const { id, ...fields } = project;
  db.update(projects).set(fields).where(eq(projects.id, id)).run();
}

/** Apaga o projeto e as seções dele; as tarefas voltam pra Entrada (nada de tarefa some). */
export async function deleteProjectMovingTasks(id: string): Promise<void> {
  db.transaction((tx) => {
    tx.update(tasks)
      .set({ projectId: INBOX_PROJECT_ID, sectionId: null })
      .where(eq(tasks.projectId, id))
      .run();
    tx.delete(sections).where(eq(sections.projectId, id)).run();
    tx.delete(projects).where(eq(projects.id, id)).run();
  });
}

export async function insertSection(section: Section): Promise<void> {
  db.insert(sections).values(section).run();
}

export async function updateSection(section: Section): Promise<void> {
  const { id, ...fields } = section;
  db.update(sections).set(fields).where(eq(sections.id, id)).run();
}

/** Apaga a seção; as tarefas ficam no projeto, sem seção. */
export async function deleteSectionKeepingTasks(id: string): Promise<void> {
  db.transaction((tx) => {
    tx.update(tasks).set({ sectionId: null }).where(eq(tasks.sectionId, id)).run();
    tx.delete(sections).where(eq(sections.id, id)).run();
  });
}

export async function insertLabel(label: Label): Promise<void> {
  db.insert(labels).values(label).run();
}

export async function updateLabel(label: Label): Promise<void> {
  const { id, ...fields } = label;
  db.update(labels).set(fields).where(eq(labels.id, id)).run();
}

/** Apaga a etiqueta e tira ela de todas as tarefas. */
export async function deleteLabelEverywhere(id: string): Promise<void> {
  db.transaction((tx) => {
    tx.delete(taskLabels).where(eq(taskLabels.labelId, id)).run();
    tx.delete(labels).where(eq(labels.id, id)).run();
  });
}

// ---------- Ordem manual e mover (reordenar por arrastar) ----------

/** Grava a ordem das seções: a posição na lista vira o `sortOrder`. */
export async function saveSectionOrder(orderedIds: readonly string[]): Promise<void> {
  db.transaction((tx) => {
    orderedIds.forEach((id, index) => {
      tx.update(sections).set({ sortOrder: index }).where(eq(sections.id, id)).run();
    });
  });
}

/** Grava a ordem dos projetos. A Entrada fica sempre em 0; os demais vêm depois dela. */
export async function saveProjectOrder(orderedIds: readonly string[]): Promise<void> {
  db.transaction((tx) => {
    orderedIds
      .filter((id) => id !== INBOX_PROJECT_ID)
      .forEach((id, index) => {
        tx.update(projects)
          .set({ sortOrder: index + 1 })
          .where(eq(projects.id, id))
          .run();
      });
  });
}

/** Leva a seção e as tarefas dela (de qualquer status) pra outro projeto, no fim da ordem. */
export async function moveSectionToProject(
  sectionId: string,
  projectId: string,
  sortOrder: number,
): Promise<void> {
  db.transaction((tx) => {
    tx.update(sections).set({ projectId, sortOrder }).where(eq(sections.id, sectionId)).run();
    tx.update(tasks).set({ projectId }).where(eq(tasks.sectionId, sectionId)).run();
  });
}
