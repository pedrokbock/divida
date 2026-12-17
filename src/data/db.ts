// Conexão única com o SQLite local. O arquivo fica na pasta privada do app.
import { drizzle } from 'drizzle-orm/expo-sqlite';
import { openDatabaseSync } from 'expo-sqlite';

import * as schema from './schema';

// enableChangeListener: o SQLite avisa quando uma tabela muda, e o useLiveQuery
// do Drizzle usa esse aviso pra atualizar as telas sozinho.
const sqlite = openDatabaseSync('divida.db', { enableChangeListener: true });

export const db = drizzle(sqlite, { schema });
