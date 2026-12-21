import { desc, eq } from 'drizzle-orm';
import { useLiveQuery } from 'drizzle-orm/expo-sqlite';

import type { TaskEventType } from '@/core/rules-engine';
import { db } from '@/data/db';
import { taskEvents } from '@/data/schema';

import { describeTaskEvent, type TaskHistoryItem } from './history';

/** Histórico da tarefa, do mais novo ao mais antigo; atualiza sozinho. */
export function useTaskHistory(taskId: string): TaskHistoryItem[] {
  const { data } = useLiveQuery(
    db.select().from(taskEvents).where(eq(taskEvents.taskId, taskId)).orderBy(desc(taskEvents.at)),
    [taskId],
  );
  return (data ?? []).map((row) => ({
    id: row.id,
    type: row.type as TaskEventType,
    at: row.at,
    ...describeTaskEvent(row.type, row.meta),
  }));
}
