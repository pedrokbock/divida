// Repositório de configurações simples (tabela settings, chave e valor em texto).
import { eq } from 'drizzle-orm';

import { db } from './db';
import { settings } from './schema';

export async function getSetting(key: string): Promise<string | null> {
  const row = db.select().from(settings).where(eq(settings.key, key)).get();
  return row?.value ?? null;
}

export async function setSetting(key: string, value: string): Promise<void> {
  db.insert(settings)
    .values({ key, value })
    .onConflictDoUpdate({ target: settings.key, set: { value } })
    .run();
}
