// Casos de uso de ordem manual e de mover seção. Valida, grava e devolve Result;
// nunca rejeita (a tela só mostra a mensagem).
import * as rules from '@/core/rules-engine';
import type { Result } from '@/core/rules-engine';
import * as repo from '@/data/organization-repo';

const SAVE_FAILED = 'Não foi possível salvar. Tente de novo.';

async function guarded(name: string, fn: () => Promise<Result>): Promise<Result> {
  try {
    return await fn();
  } catch (e) {
    console.warn(`[organizar] ${name} falhou`, e);
    return { ok: false, error: SAVE_FAILED };
  }
}

/** A posição de cada seção na lista vira a ordem manual. */
export function reorderSections(orderedIds: readonly string[]): Promise<Result> {
  return guarded('reorderSections', async () => {
    await repo.saveSectionOrder(orderedIds);
    return { ok: true, value: undefined };
  });
}

/** A posição de cada projeto na lista vira a ordem manual (a Entrada continua primeira). */
export function reorderProjects(orderedIds: readonly string[]): Promise<Result> {
  return guarded('reorderProjects', async () => {
    await repo.saveProjectOrder(orderedIds);
    return { ok: true, value: undefined };
  });
}

/** Move a seção (com as tarefas dela) pra outro projeto. Nome repetido no destino não passa. */
export function moveSection(sectionId: string, projectId: string): Promise<Result> {
  return guarded('moveSection', async () => {
    const section = await repo.findSection(sectionId);
    if (!section) return { ok: false, error: 'Seção não encontrada.' };
    if (section.projectId === projectId) return { ok: true, value: undefined };
    if (!(await repo.findProject(projectId)))
      return { ok: false, error: 'Projeto não encontrado.' };
    const target = await repo.findSections(projectId);
    const clash = rules.normalizeName(
      section.name,
      target.map((s) => s.name),
      'seção',
    );
    if (!clash.ok)
      return { ok: false, error: 'O projeto de destino já tem uma seção com esse nome.' };
    await repo.moveSectionToProject(
      sectionId,
      projectId,
      Math.max(0, ...target.map((s) => s.sortOrder)) + 1,
    );
    return { ok: true, value: undefined };
  });
}
