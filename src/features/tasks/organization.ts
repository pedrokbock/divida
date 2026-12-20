// Casos de uso de projetos, seções e etiquetas (ADR 0014). Nome e cor são
// conferidos no rules-engine; aqui só se lê, grava e registra.
import * as rules from '@/core/rules-engine';
import type { Label, Project, Result, Section } from '@/core/rules-engine';
import * as repo from '@/data/organization-repo';
import { now } from '@/lib/clock';
import { newId } from '@/lib/id';

const SAVE_FAILED = 'Não foi possível salvar. Tente de novo.';

async function guarded<T>(name: string, fn: () => Promise<Result<T>>): Promise<Result<T>> {
  try {
    return await fn();
  } catch (e) {
    console.warn(`[organização] ${name} falhou`, e);
    return { ok: false, error: SAVE_FAILED };
  }
}

/** Garante a Entrada (projeto fixo). Roda ao abrir o app. Nunca rejeita. */
export async function ensureInboxProject(): Promise<void> {
  try {
    await repo.ensureInbox(now());
  } catch (e) {
    console.warn('[organização] falha ao garantir a Entrada', e);
  }
}

function colorOrDefault(color: string | undefined): Result<string> {
  return color === undefined
    ? { ok: true, value: rules.DEFAULT_COLOR }
    : rules.normalizeColor(color);
}

// ---------- Projetos ----------

export function listProjects(): Promise<Project[]> {
  return repo.findProjects();
}

export function createProject(
  name: string,
  options: { color?: string; favorite?: boolean } = {},
): Promise<Result<Project>> {
  return guarded('createProject', async () => {
    const existing = await repo.findProjects();
    const clean = rules.normalizeName(
      name,
      existing.map((p) => p.name),
      'projeto',
    );
    if (!clean.ok) return clean;
    const color = colorOrDefault(options.color);
    if (!color.ok) return color;
    const project: Project = {
      id: newId(),
      name: clean.value,
      color: color.value,
      favorite: options.favorite ?? false,
      sortOrder: Math.max(0, ...existing.map((p) => p.sortOrder)) + 1,
      createdAt: now(),
    };
    await repo.insertProject(project);
    return { ok: true, value: project };
  });
}

/** Renomeia, troca a cor ou favorita. A Entrada só aceita cor e favorito (nome fixo). */
export function updateProject(
  id: string,
  patch: { name?: string; color?: string; favorite?: boolean },
): Promise<Result<Project>> {
  return guarded('updateProject', async () => {
    const project = await repo.findProject(id);
    if (!project) return { ok: false, error: 'Projeto não encontrado.' };
    let name = project.name;
    if (patch.name !== undefined && patch.name.trim() !== project.name) {
      const allowed = rules.canChangeProject(id, 'renomear');
      if (!allowed.ok) return allowed;
      const others = (await repo.findProjects()).filter((p) => p.id !== id).map((p) => p.name);
      const clean = rules.normalizeName(patch.name, others, 'projeto');
      if (!clean.ok) return clean;
      name = clean.value;
    }
    let color = project.color;
    if (patch.color !== undefined) {
      const c = rules.normalizeColor(patch.color);
      if (!c.ok) return c;
      color = c.value;
    }
    const next: Project = { ...project, name, color, favorite: patch.favorite ?? project.favorite };
    await repo.updateProject(next);
    return { ok: true, value: next };
  });
}

/** Apaga o projeto e as seções dele. As tarefas não somem: voltam pra Entrada. */
export function deleteProject(id: string): Promise<Result> {
  return guarded('deleteProject', async () => {
    const allowed = rules.canChangeProject(id, 'apagar');
    if (!allowed.ok) return allowed;
    if (!(await repo.findProject(id))) return { ok: false, error: 'Projeto não encontrado.' };
    await repo.deleteProjectMovingTasks(id);
    return { ok: true, value: undefined };
  });
}

// ---------- Seções ----------

export function listSections(projectId?: string): Promise<Section[]> {
  return repo.findSections(projectId);
}

export function createSection(projectId: string, name: string): Promise<Result<Section>> {
  return guarded('createSection', async () => {
    if (!(await repo.findProject(projectId)))
      return { ok: false, error: 'Projeto não encontrado.' };
    const existing = await repo.findSections(projectId);
    const clean = rules.normalizeName(
      name,
      existing.map((s) => s.name),
      'seção',
    );
    if (!clean.ok) return clean;
    const section: Section = {
      id: newId(),
      projectId,
      name: clean.value,
      sortOrder: Math.max(0, ...existing.map((s) => s.sortOrder)) + 1,
      createdAt: now(),
    };
    await repo.insertSection(section);
    return { ok: true, value: section };
  });
}

export function renameSection(id: string, name: string): Promise<Result<Section>> {
  return guarded('renameSection', async () => {
    const section = await repo.findSection(id);
    if (!section) return { ok: false, error: 'Seção não encontrada.' };
    const others = (await repo.findSections(section.projectId))
      .filter((s) => s.id !== id)
      .map((s) => s.name);
    const clean = rules.normalizeName(name, others, 'seção');
    if (!clean.ok) return clean;
    const next = { ...section, name: clean.value };
    await repo.updateSection(next);
    return { ok: true, value: next };
  });
}

/** Apaga a seção. As tarefas ficam no projeto, sem seção. */
export function deleteSection(id: string): Promise<Result> {
  return guarded('deleteSection', async () => {
    if (!(await repo.findSection(id))) return { ok: false, error: 'Seção não encontrada.' };
    await repo.deleteSectionKeepingTasks(id);
    return { ok: true, value: undefined };
  });
}

// ---------- Etiquetas ----------

export function listLabels(): Promise<Label[]> {
  return repo.findLabels();
}

export function createLabel(name: string, color?: string): Promise<Result<Label>> {
  return guarded('createLabel', async () => {
    const existing = await repo.findLabels();
    const clean = rules.normalizeName(
      name.replace(/^@/, ''),
      existing.map((l) => l.name),
      'etiqueta',
    );
    if (!clean.ok) return clean;
    const c = colorOrDefault(color);
    if (!c.ok) return c;
    const label: Label = { id: newId(), name: clean.value, color: c.value, createdAt: now() };
    await repo.insertLabel(label);
    return { ok: true, value: label };
  });
}

export function updateLabel(
  id: string,
  patch: { name?: string; color?: string },
): Promise<Result<Label>> {
  return guarded('updateLabel', async () => {
    const label = await repo.findLabel(id);
    if (!label) return { ok: false, error: 'Etiqueta não encontrada.' };
    let name = label.name;
    if (patch.name !== undefined && patch.name.trim() !== label.name) {
      const others = (await repo.findLabels()).filter((l) => l.id !== id).map((l) => l.name);
      const clean = rules.normalizeName(patch.name.replace(/^@/, ''), others, 'etiqueta');
      if (!clean.ok) return clean;
      name = clean.value;
    }
    let color = label.color;
    if (patch.color !== undefined) {
      const c = rules.normalizeColor(patch.color);
      if (!c.ok) return c;
      color = c.value;
    }
    const next = { ...label, name, color };
    await repo.updateLabel(next);
    return { ok: true, value: next };
  });
}

/** Apaga a etiqueta e tira ela de todas as tarefas. */
export function deleteLabel(id: string): Promise<Result> {
  return guarded('deleteLabel', async () => {
    if (!(await repo.findLabel(id))) return { ok: false, error: 'Etiqueta não encontrada.' };
    await repo.deleteLabelEverywhere(id);
    return { ok: true, value: undefined };
  });
}
