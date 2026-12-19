// SQL do "apagar tudo". Puro, pra testar sem SQLite.
// A lista de tabelas vem do próprio banco (sqlite_master), então tabela nova
// criada por outra frente também é esvaziada sem mexer aqui.

/** Tabelas que nunca se esvaziam: as internas do SQLite e o registro de migrações do Drizzle. */
const KEEP = new Set(['__drizzle_migrations', 'android_metadata']);

export const LIST_TABLES_SQL = "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name";

export function tablesToWipe(names: readonly string[]): string[] {
  return names.filter((n) => !n.startsWith('sqlite_') && !KEEP.has(n));
}

function quoteIdent(name: string): string {
  return `"${name.replaceAll('"', '""')}"`;
}

/**
 * Comandos pra rodar dentro de uma transação. defer_foreign_keys adia a
 * checagem das chaves estrangeiras pro commit (task_events aponta pra tasks),
 * então a ordem dos DELETE não importa.
 */
export function buildWipeSql(tables: readonly string[]): string {
  return [
    'PRAGMA defer_foreign_keys = ON;',
    ...tables.map((t) => `DELETE FROM ${quoteIdent(t)};`),
  ].join('\n');
}
