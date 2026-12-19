import { buildWipeSql, tablesToWipe } from './sql';

describe('tablesToWipe', () => {
  it('esvazia as tabelas do app e preserva migrações e internas do SQLite', () => {
    const names = [
      '__drizzle_migrations',
      'android_metadata',
      'contract',
      'guard_events',
      'settings',
      'sqlite_sequence',
      'task_events',
      'tasks',
      'usage_daily',
    ];
    expect(tablesToWipe(names)).toEqual([
      'contract',
      'guard_events',
      'settings',
      'task_events',
      'tasks',
      'usage_daily',
    ]);
  });

  it('tabela nova de outra frente entra sem mudar o código', () => {
    expect(tablesToWipe(['backup_runs'])).toEqual(['backup_runs']);
  });
});

describe('buildWipeSql', () => {
  it('adia as chaves estrangeiras e apaga cada tabela', () => {
    expect(buildWipeSql(['tasks', 'task_events'])).toBe(
      [
        'PRAGMA defer_foreign_keys = ON;',
        'DELETE FROM "tasks";',
        'DELETE FROM "task_events";',
      ].join('\n'),
    );
  });

  it('escapa aspas no nome', () => {
    expect(buildWipeSql(['a"b'])).toContain('DELETE FROM "a""b";');
  });
});
