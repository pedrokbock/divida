// Preferências das notificações, guardadas na tabela `settings` (chave/valor)
// como um JSON só, na chave `notifications`. Valor ausente ou estragado volta
// pro padrão (8h00, tudo ligado).
import { eq } from 'drizzle-orm';
import { z } from 'zod';

import { db } from '@/data/db';
import { settings } from '@/data/schema';

export const NOTIFICATION_SETTINGS_KEY = 'notifications';

export interface NotificationSettings {
  morningEnabled: boolean;
  morningHour: number;
  morningMinute: number;
  taskRemindersEnabled: boolean;
}

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  morningEnabled: true,
  morningHour: 8,
  morningMinute: 0,
  taskRemindersEnabled: true,
};

const schema = z.object({
  morningEnabled: z.boolean(),
  morningHour: z.number().int().min(0).max(23),
  morningMinute: z.number().int().min(0).max(59),
  taskRemindersEnabled: z.boolean(),
});

/** Lê o JSON guardado. Campo inválido ou ausente fica com o padrão. */
export function parseNotificationSettings(raw: string | null | undefined): NotificationSettings {
  if (!raw) return { ...DEFAULT_NOTIFICATION_SETTINGS };
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { ...DEFAULT_NOTIFICATION_SETTINGS };
  }
  if (typeof data !== 'object' || data === null) return { ...DEFAULT_NOTIFICATION_SETTINGS };
  const merged: Record<string, unknown> = { ...DEFAULT_NOTIFICATION_SETTINGS };
  const shape = schema.shape;
  for (const key of Object.keys(shape) as (keyof NotificationSettings)[]) {
    const value = (data as Record<string, unknown>)[key];
    if (shape[key].safeParse(value).success) merged[key] = value;
  }
  return schema.parse(merged);
}

export async function loadNotificationSettings(): Promise<NotificationSettings> {
  const rows = await db
    .select({ value: settings.value })
    .from(settings)
    .where(eq(settings.key, NOTIFICATION_SETTINGS_KEY))
    .limit(1);
  return parseNotificationSettings(rows[0]?.value);
}

/** Grava as preferências (completas) e devolve o que ficou salvo. */
export async function saveNotificationSettings(
  patch: Partial<NotificationSettings>,
): Promise<NotificationSettings> {
  const current = await loadNotificationSettings();
  const next = schema.parse({ ...current, ...patch });
  const value = JSON.stringify(next);
  await db
    .insert(settings)
    .values({ key: NOTIFICATION_SETTINGS_KEY, value })
    .onConflictDoUpdate({ target: settings.key, set: { value } });
  return next;
}
