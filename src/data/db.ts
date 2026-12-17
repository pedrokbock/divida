// Conexão única com o SQLite local. O arquivo fica na pasta privada do app.
import { drizzle } from 'drizzle-orm/expo-sqlite';
import { openDatabaseSync } from 'expo-sqlite';

import * as schema from './schema';

const sqlite = openDatabaseSync('divida.db');

export const db = drizzle(sqlite, { schema });
