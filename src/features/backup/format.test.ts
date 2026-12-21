import {
  BACKUP_APP_ID,
  BACKUP_FORMAT_VERSION,
  backupFileName,
  buildBackup,
  checkImportAllowed,
  parseBackup,
  serializeBackup,
  summarizeBackup,
  validateBackup,
  type BackupData,
  type BackupFile,
} from './format';
import { TASK_DEFAULTS, legacyRules } from '@/core/rules-engine';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const T0 = Date.UTC(2026, 11, 17, 12, 0); // 17/12/2026 9h00 em Brasília

const BASE_TASK = { ...TASK_DEFAULTS, plannedAt: null };

function sampleData(): BackupData {
  return {
    projects: [
      {
        id: 'inbox',
        name: 'Entrada',
        color: '#808080',
        favorite: false,
        sortOrder: 0,
        createdAt: T0,
      },
      { id: 'p1', name: 'Saúde', color: '#299438', favorite: true, sortOrder: 1, createdAt: T0 },
    ],
    sections: [{ id: 's1', projectId: 'p1', name: 'Treino', sortOrder: 1, createdAt: T0 }],
    labels: [{ id: 'l1', name: 'rotina', color: '#4073ff', createdAt: T0 }],
    appCategories: [
      { package: 'com.jogo', androidCategory: 0, manualCategory: null },
      { package: 'com.x', androidCategory: null, manualCategory: 'social' },
    ],
    taskLabels: [{ taskId: 't-open', labelId: 'l1' }],
    tasks: [
      {
        ...BASE_TASK,
        id: 't-open',
        title: 'Mandar o relatório',
        kind: 'timed',
        dueAt: T0 + 3 * HOUR,
        status: 'open',
        doneAt: null,
        archivedAt: null,
        archiveReason: null,
        reschedules: 0,
        createdAt: T0,
      },
      {
        ...BASE_TASK,
        id: 't-done',
        title: 'Pagar a conta',
        kind: 'end_of_day',
        dueAt: T0 + 10 * HOUR,
        status: 'done',
        doneAt: T0 + 2 * HOUR,
        archivedAt: null,
        archiveReason: null,
        reschedules: 1,
        createdAt: T0 - DAY,
      },
      {
        ...BASE_TASK,
        id: 't-arch',
        title: 'Ir à academia',
        kind: 'end_of_day',
        dueAt: T0 - HOUR,
        status: 'archived',
        doneAt: null,
        archivedAt: T0,
        archiveReason: 'Choveu muito e a academia fechou mais cedo, não deu pra ir mesmo.',
        reschedules: 0,
        createdAt: T0 - 2 * DAY,
      },
    ],
    absenceDebts: [
      {
        id: 'service_dead:' + (T0 - 5 * HOUR),
        taskId: 't-arch',
        cause: 'service_dead',
        startedAt: T0 - 5 * HOUR,
        endedAt: T0 - 2 * HOUR,
        chargedMs: 3 * HOUR,
        createdAt: T0 - HOUR,
      },
    ],
    taskEvents: [
      { id: 'e1', taskId: 't-open', type: 'created', at: T0, meta: null },
      { id: 'e2', taskId: 't-done', type: 'done', at: T0 + 2 * HOUR, meta: '{"late":false}' },
      { id: 'e3', taskId: 't-arch', type: 'archived', at: T0, meta: '{}' },
    ],
    contracts: [
      {
        id: 'c1',
        rules: legacyRules(['tiktok', 'kwai'], ['instagram_reels']),
        effectiveAt: T0 - 5 * DAY,
        lockedUntil: T0 + 16 * DAY,
        createdAt: T0 - 5 * DAY,
      },
    ],
    guardEvents: [{ id: 'g1', type: 'service_started', at: T0, meta: null }],
    usageDaily: [
      {
        day: '2026-12-16',
        package: 'com.zhiliaoapp.musically',
        foregroundMs: 120_000,
        opens: 3,
        blockedOpens: 2,
      },
    ],
    settings: {
      notifications: '{"morningEnabled":true,"morningHour":8,"morningMinute":0}',
      'guard.timeline_version': '42',
    },
  };
}

function sampleFile(): BackupFile {
  return buildBackup(sampleData(), T0);
}

/** Cópia mutável do arquivo, já passada por JSON (como viria de fora). */
function raw(): Record<string, any> {
  return JSON.parse(serializeBackup(sampleFile()));
}

function errorsOf(input: unknown): string[] {
  const r = validateBackup(input);
  if (r.ok) throw new Error('esperava erro, veio ok');
  return r.errors;
}

function expectError(input: unknown, fragment: string | RegExp): void {
  const errors = errorsOf(input);
  const hit = errors.some((e) =>
    typeof fragment === 'string' ? e.includes(fragment) : fragment.test(e),
  );
  if (!hit) throw new Error(`nenhum erro com ${String(fragment)}:\n${errors.join('\n')}`);
}

describe('formato 3 (modelo de tarefas do Todoist)', () => {
  it('o formato novo é o 4', () => {
    expect(BACKUP_FORMAT_VERSION).toBe(7);
  });

  it('ida e volta guarda projetos, seções, etiquetas, passos e tarefa sem data', () => {
    const data = sampleData();
    data.tasks[0] = { ...data.tasks[0], projectId: 'p1', sectionId: 's1', priority: 1 };
    data.tasks[1] = { ...data.tasks[1], parentId: 't-open', recurrenceId: 'rot' };
    data.tasks.push({
      ...BASE_TASK,
      id: 't-none',
      title: 'Algum dia',
      kind: 'end_of_day',
      dueAt: null,
      status: 'open',
      doneAt: null,
      archivedAt: null,
      archiveReason: null,
      reschedules: 0,
      createdAt: T0,
    });
    const file = buildBackup(data, T0);
    expect(parseBackup(serializeBackup(file))).toEqual({ ok: true, value: file });
  });

  it('ida e volta guarda descrição e duração da tarefa', () => {
    const data = sampleData();
    data.tasks[0] = { ...data.tasks[0], description: '**nota** - item', durationMin: 90 };
    const file = buildBackup(data, T0);
    const back = parseBackup(serializeBackup(file));
    expect(back).toEqual({ ok: true, value: file });
    expect(back.ok && back.value.tasks[0]).toMatchObject({
      description: '**nota** - item',
      durationMin: 90,
    });
  });

  it('ida e volta guarda o lembrete próprio e recusa valor inválido', () => {
    const data = sampleData();
    data.tasks[0] = { ...data.tasks[0], reminderOffsetMin: 60 };
    const file = buildBackup(data, T0);
    expect(parseBackup(serializeBackup(file))).toEqual({ ok: true, value: file });
    const bad = JSON.parse(serializeBackup(file));
    bad.tasks[0].reminderOffsetMin = -5;
    expect(validateBackup(bad).ok).toBe(false);
  });

  it('descrição ou duração inválidas no arquivo são recusadas', () => {
    const file = JSON.parse(serializeBackup(buildBackup(sampleData(), T0)));
    file.tasks[0].durationMin = 99999;
    expect(validateBackup(file).ok).toBe(false);
  });

  it('backup antigo (formato 2, sem campos novos) importa: Entrada, P4, data planejada = prazo', () => {
    const old = raw();
    old.formatVersion = 2;
    for (const key of ['projects', 'sections', 'labels', 'taskLabels']) delete old[key];
    for (const t of old.tasks) {
      for (const key of [
        'plannedAt',
        'projectId',
        'sectionId',
        'parentId',
        'priority',
        'recurrenceId',
        'sortOrder',
      ]) {
        delete t[key];
      }
    }
    const r = validateBackup(old);
    if (!r.ok) throw new Error(r.errors.join(' | '));
    expect(r.value.projects).toEqual([]);
    expect(r.value.taskLabels).toEqual([]);
    expect(r.value.tasks[0]).toMatchObject({
      projectId: 'inbox',
      sectionId: null,
      parentId: null,
      priority: 4,
      recurrenceId: null,
      sortOrder: 0,
      plannedAt: r.value.tasks[0].dueAt,
      // Formato 5 e anteriores não têm descrição nem duração.
      description: null,
      durationMin: null,
      reminderOffsetMin: null,
    });
  });

  it('recusa referências quebradas: projeto, seção de outro projeto, pai, etiqueta', () => {
    const a = raw();
    a.tasks[0].projectId = 'nao-existe';
    expectError(a, 'aponta pra projeto que não está no backup');
    const b = raw();
    b.tasks[0].sectionId = 's1'; // a seção é do p1, a tarefa está na Entrada
    expectError(b, 'seção que não é do projeto dela');
    const c = raw();
    c.tasks[0].parentId = 'sumiu';
    expectError(c, 'é passo de uma tarefa que não está no backup');
    const d = raw();
    d.taskLabels = [{ taskId: 't-open', labelId: 'zz' }];
    expectError(d, 'Etiqueta de tarefa aponta');
  });

  it('recusa ciclo de passos e passo dele mesmo', () => {
    const a = raw();
    a.tasks[0].parentId = 't-done';
    a.tasks[1].parentId = 't-open';
    expectError(a, 'ciclo de passos');
    const b = raw();
    b.tasks[0].parentId = 't-open';
    expectError(b, 'passo dela mesma');
  });

  it('valida prioridade, cor e tipo de evento novo', () => {
    const a = raw();
    a.tasks[0].priority = 9;
    expectError(a, 'priority');
    const b = raw();
    b.projects[1].color = 'verde';
    expectError(b, 'cor #RRGGBB');
    const c = raw();
    c.taskEvents.push({ id: 'e9', taskId: 't-open', type: 'uncompleted', at: T0, meta: null });
    c.taskEvents.push({ id: 'e10', taskId: 't-open', type: 'date_changed', at: T0, meta: null });
    expect(validateBackup(c).ok).toBe(true);
  });
});

describe('buildBackup', () => {
  it('põe identificação, versão e data', () => {
    const b = sampleFile();
    expect(b.app).toBe(BACKUP_APP_ID);
    expect(b.formatVersion).toBe(BACKUP_FORMAT_VERSION);
    expect(b.exportedAt).toBe(T0);
  });

  it('tira as chaves de ajuste que são do aparelho', () => {
    expect(sampleFile().settings).toEqual({ notifications: sampleData().settings.notifications });
  });

  it('mantém todas as linhas das tabelas', () => {
    const b = sampleFile();
    const d = sampleData();
    expect(b.tasks).toEqual(d.tasks);
    expect(b.taskEvents).toEqual(d.taskEvents);
    expect(b.contracts).toEqual(d.contracts);
    expect(b.guardEvents).toEqual(d.guardEvents);
    expect(b.usageDaily).toEqual(d.usageDaily);
  });
});

describe('ida e volta', () => {
  it('serializar e importar devolve o mesmo backup', () => {
    const b = sampleFile();
    const r = parseBackup(serializeBackup(b));
    expect(r).toEqual({ ok: true, value: b });
  });

  it('backup vazio (app recém-instalado) também vale', () => {
    const empty = buildBackup(
      {
        projects: [],
        sections: [],
        labels: [],
        taskLabels: [],
        tasks: [],
        taskEvents: [],
        contracts: [],
        guardEvents: [],
        usageDaily: [],
        absenceDebts: [],
        appCategories: [],
        settings: {},
      },
      T0,
    );
    expect(parseBackup(serializeBackup(empty)).ok).toBe(true);
  });

  it('backup sem absenceDebts (feito antes da dívida por ausência) vale e vira lista vazia', () => {
    const { absenceDebts: _omit, ...old } = sampleFile();
    const r = parseBackup(JSON.stringify(old));
    expect(r.ok && r.value.absenceDebts).toEqual([]);
  });

  it('dívida por ausência que aponta pra tarefa fora do backup é recusada', () => {
    const b = sampleFile();
    b.absenceDebts[0].taskId = 'nao-existe';
    const r = parseBackup(serializeBackup(b));
    expect(r.ok).toBe(false);
    expect(!r.ok && r.errors.join(' ')).toMatch(/Dívida por ausência/);
  });

  it('aceita BOM e espaços em volta do texto colado', () => {
    const text = `﻿\n  ${serializeBackup(sampleFile())}  \n`;
    expect(parseBackup(text).ok).toBe(true);
  });

  it('ignora chave do aparelho que venha no arquivo', () => {
    const r = raw();
    r.settings['guard.timeline_version'] = '99';
    const v = validateBackup(r);
    expect(v.ok && v.value.settings).toEqual({
      notifications: sampleData().settings.notifications,
    });
  });
});

describe('parseBackup: texto', () => {
  it('texto vazio pede pra colar', () => {
    expect(parseBackup('   ')).toEqual({
      ok: false,
      errors: ['Cole o conteúdo do backup antes de importar.'],
    });
  });

  it('JSON quebrado', () => {
    const r = parseBackup(serializeBackup(sampleFile()).slice(0, 100));
    expect(r.ok).toBe(false);
    expect(!r.ok && r.errors[0]).toMatch(/não é um JSON válido/);
  });
});

describe('validateBackup: identificação e versão', () => {
  it.each([null, 42, 'texto', [], true])('recusa raiz que não é objeto (%p)', (v) => {
    expect(errorsOf(v)[0]).toMatch(/deveria ser um objeto JSON/);
  });

  it('recusa arquivo de outro app', () => {
    const r = raw();
    r.app = 'outro';
    expect(errorsOf(r)).toEqual(['Este arquivo não é um backup do Dívida.']);
  });

  it('recusa sem campo app', () => {
    const r = raw();
    delete r.app;
    expect(errorsOf(r)).toEqual(['Este arquivo não é um backup do Dívida.']);
  });

  it.each([undefined, '1', 0, -1, 1.5, null])('recusa versão inválida (%p)', (v) => {
    const r = raw();
    r.formatVersion = v;
    expect(errorsOf(r)[0]).toMatch(/Versão do formato/);
  });

  it('recusa versão mais nova pedindo pra atualizar o app', () => {
    const r = raw();
    r.formatVersion = BACKUP_FORMAT_VERSION + 1;
    expect(errorsOf(r)[0]).toMatch(/versão mais nova.*Atualize o app/);
  });

  it('recusa campo desconhecido na raiz', () => {
    const r = raw();
    r.extra = 1;
    expectError(r, 'campo desconhecido "extra"');
  });

  it.each(['tasks', 'taskEvents', 'contracts', 'guardEvents', 'usageDaily', 'settings'])(
    'recusa sem a lista %s',
    (field) => {
      const r = raw();
      delete r[field];
      expectError(r, `Campo "${field}" está faltando`);
    },
  );

  it.each(['tasks', 'taskEvents', 'contracts', 'guardEvents', 'usageDaily'])(
    'recusa %s que não é lista',
    (field) => {
      const r = raw();
      r[field] = {};
      expectError(r, `Campo "${field}" deveria ser lista, veio objeto`);
    },
  );

  it('recusa exportedAt ausente ou inválido', () => {
    const r = raw();
    delete r.exportedAt;
    expectError(r, 'campo "exportedAt" está faltando');
    r.exportedAt = 'ontem';
    expectError(r, 'campo "exportedAt" deveria ser número inteiro, veio texto');
  });
});

describe('validateBackup: tarefas', () => {
  it('recusa item que não é objeto', () => {
    const r = raw();
    r.tasks.push('tarefa');
    expectError(r, 'Tarefa 4: deveria ser objeto, veio texto');
  });

  it.each([
    'id',
    'title',
    'kind',
    'dueAt',
    'status',
    'doneAt',
    'archivedAt',
    'archiveReason',
    'reschedules',
    'createdAt',
  ])('recusa sem o campo %s', (field) => {
    const r = raw();
    delete r.tasks[0][field];
    expectError(r, `Tarefa 1: campo "${field}" está faltando`);
  });

  it('recusa título vazio', () => {
    const r = raw();
    r.tasks[0].title = '   ';
    expectError(r, 'Tarefa 1: campo "title" está vazio');
  });

  it('recusa tipo desconhecido', () => {
    const r = raw();
    r.tasks[0].kind = 'weekly';
    expectError(r, 'campo "kind" tem valor inválido "weekly"');
  });

  it('recusa status desconhecido', () => {
    const r = raw();
    r.tasks[0].status = 'deleted';
    expectError(r, 'campo "status" tem valor inválido "deleted"');
  });

  it.each([1.5, -1, '10', NaN, Number.MAX_SAFE_INTEGER])('recusa dueAt inválido (%p)', (v) => {
    const r = raw();
    r.tasks[0].dueAt = v;
    expectError(r, /Tarefa 1: campo "dueAt"/);
  });

  it('recusa reschedules negativo', () => {
    const r = raw();
    r.tasks[0].reschedules = -1;
    expectError(r, 'campo "reschedules" fora do intervalo');
  });

  it('recusa campo desconhecido na tarefa', () => {
    const r = raw();
    r.tasks[0].weight = 'pesada';
    expectError(r, 'Tarefa 1: campo desconhecido "weight"');
  });

  it('recusa aberta com data de conclusão', () => {
    const r = raw();
    r.tasks[0].doneAt = T0;
    expectError(r, 'está aberta mas tem data de conclusão');
  });

  it('recusa concluída sem data de conclusão', () => {
    const r = raw();
    r.tasks[1].doneAt = null;
    expectError(r, 'está concluída mas sem data de conclusão');
  });

  it('recusa arquivada sem data de arquivamento', () => {
    const r = raw();
    r.tasks[2].archivedAt = null;
    expectError(r, 'está arquivada mas sem data de arquivamento');
  });

  it('recusa arquivada sem justificativa', () => {
    const r = raw();
    r.tasks[2].archiveReason = null;
    expectError(r, 'está arquivada sem justificativa');
    r.tasks[2].archiveReason = '  ';
    expectError(r, 'está arquivada sem justificativa');
  });

  it('recusa justificativa em tarefa não arquivada', () => {
    const r = raw();
    r.tasks[1].archiveReason = 'motivo';
    expectError(r, 'tem justificativa de arquivamento mas não está arquivada');
  });

  it('recusa id de tarefa repetido', () => {
    const r = raw();
    r.tasks[1].id = 't-open';
    expectError(r, 'Id de tarefa repetido: "t-open"');
  });
});

describe('validateBackup: eventos de tarefa', () => {
  it('recusa tipo desconhecido', () => {
    const r = raw();
    r.taskEvents[0].type = 'paid';
    expectError(r, 'Evento de tarefa 1: campo "type" tem valor inválido "paid"');
  });

  it('recusa meta que não é JSON', () => {
    const r = raw();
    r.taskEvents[0].meta = '{quebrado';
    expectError(r, 'Evento de tarefa 1: campo "meta" não é um JSON válido');
  });

  it('recusa meta como objeto (no arquivo ele é texto)', () => {
    const r = raw();
    r.taskEvents[0].meta = { a: 1 };
    expectError(r, 'campo "meta" deveria ser texto ou null, veio objeto');
  });

  it('recusa evento de tarefa que não está no backup', () => {
    const r = raw();
    r.taskEvents[0].taskId = 'sumiu';
    expectError(r, 'Evento de tarefa "e1" aponta pra tarefa que não está no backup');
  });

  it('recusa id repetido', () => {
    const r = raw();
    r.taskEvents[1].id = 'e1';
    expectError(r, 'Id de evento de tarefa repetido: "e1"');
  });
});

/** Contrato do backup antigo (formato 1): alvos fixos em vez de regras. */
function legacyRaw(): Record<string, any> {
  const r = raw();
  r.formatVersion = 1;
  delete r.contracts[0].rules;
  r.contracts[0].apps = ['tiktok', 'kwai'];
  r.contracts[0].content = ['instagram_reels'];
  return r;
}

describe('validateBackup: contratos', () => {
  it('aceita o formato 1 e converte os alvos em regras "com dívida"', () => {
    const result = validateBackup(legacyRaw());
    if (!result.ok) throw new Error(result.errors.join('; '));
    const rules = result.value.contracts[0].rules;
    expect(rules.map((r) => [r.packageName, r.scope, r.when])).toEqual([
      ['com.instagram.android', 'short_video', 'debt'],
      ['com.kwai.video', 'app', 'debt'],
      ['com.zhiliaoapp.musically', 'app', 'debt'],
    ]);
  });

  it('formato 1: recusa alvo desconhecido', () => {
    const r = legacyRaw();
    r.contracts[0].apps = ['tiktok', 'instagram'];
    expectError(r, 'Contrato 1: campo "apps" tem valor inválido "instagram"');
  });

  it('formato 1: recusa alvo repetido', () => {
    const r = legacyRaw();
    r.contracts[0].apps = ['tiktok', 'tiktok'];
    expectError(r, 'campo "apps" tem valor repetido "tiktok"');
  });

  it('recusa regra inválida', () => {
    const r = raw();
    r.contracts[0].rules[0].scope = 'feed';
    expectError(r, 'Contrato 1: campo "rules" tem regra inválida');
  });

  it('recusa app protegido e app repetido', () => {
    const r = raw();
    r.contracts[0].rules[0].packageName = 'com.android.settings';
    expectError(r, 'campo "rules" tem regra inválida, repetida ou de app protegido');
    const dup = raw();
    dup.contracts[0].rules.push({ ...dup.contracts[0].rules[0] });
    expectError(dup, 'campo "rules" tem regra inválida, repetida ou de app protegido');
  });

  it('recusa contrato sem regras nem alvos', () => {
    const r = raw();
    delete r.contracts[0].rules;
    expectError(r, 'Contrato 1: campo "rules" está faltando');
  });

  it('aceita contrato sem regras (afrouxado até zero)', () => {
    const r = raw();
    r.contracts[0].rules = [];
    expect(validateBackup(r).ok).toBe(true);
  });

  it('recusa contrato que vale antes de ser criado', () => {
    const r = raw();
    r.contracts[0].effectiveAt = r.contracts[0].createdAt - 1;
    expectError(r, 'Contrato 1: começa a valer antes de ter sido criado');
  });

  it('recusa trava que termina antes de valer', () => {
    const r = raw();
    r.contracts[0].lockedUntil = r.contracts[0].effectiveAt - 1;
    expectError(r, 'Contrato 1: a trava termina antes de o contrato valer');
  });

  it('aceita afrouxamento agendado (vale no futuro)', () => {
    const r = raw();
    r.contracts.push({
      id: 'c2',
      rules: legacyRules(['tiktok'], []),
      effectiveAt: T0 + 17 * DAY,
      lockedUntil: T0 + 38 * DAY,
      createdAt: T0,
    });
    expect(validateBackup(r).ok).toBe(true);
  });

  it('recusa id repetido', () => {
    const r = raw();
    r.contracts.push({ ...r.contracts[0] });
    expectError(r, 'Id de contrato repetido: "c1"');
  });
});

describe('validateBackup: log de guarda, uso e ajustes', () => {
  it('recusa evento de guarda sem tipo', () => {
    const r = raw();
    r.guardEvents[0].type = '';
    expectError(r, 'Evento de guarda 1: campo "type" está vazio');
  });

  it('recusa evento de guarda repetido', () => {
    const r = raw();
    r.guardEvents.push({ ...r.guardEvents[0] });
    expectError(r, 'Id de evento de guarda repetido: "g1"');
  });

  it.each(['16/12/2026', '2026-13-01', '2026-12-32', '2026-1-1'])(
    'recusa dia em formato errado (%s)',
    (day) => {
      const r = raw();
      r.usageDaily[0].day = day;
      expectError(r, 'campo "day" deveria ser uma data AAAA-MM-DD');
    },
  );

  it('recusa contador negativo', () => {
    const r = raw();
    r.usageDaily[0].opens = -2;
    expectError(r, 'Uso diário 1: campo "opens" fora do intervalo');
  });

  it('recusa dia e pacote repetidos', () => {
    const r = raw();
    r.usageDaily.push({ ...r.usageDaily[0] });
    expectError(r, 'Uso diário repetido: "2026-12-16 com.zhiliaoapp.musically"');
  });

  it('recusa ajustes que não são objeto', () => {
    const r = raw();
    r.settings = [];
    expectError(r, 'Campo "settings" deveria ser objeto, veio lista');
  });

  it('recusa valor de ajuste que não é texto', () => {
    const r = raw();
    r.settings.notifications = { morningEnabled: true };
    expectError(r, 'Ajuste "notifications": deveria ser texto, veio objeto');
  });
});

describe('validateBackup: mensagens', () => {
  it('junta vários erros de uma vez', () => {
    const r = raw();
    r.tasks[0].kind = 'x';
    r.contracts[0].rules = 'y';
    expect(errorsOf(r).length).toBeGreaterThanOrEqual(2);
  });

  it('limita a lista de erros e conta o resto', () => {
    const r = raw();
    r.tasks = Array.from({ length: 15 }, () => 'ruim');
    r.taskEvents = [];
    r.taskLabels = [];
    r.absenceDebts = [];
    const errors = errorsOf(r);
    expect(errors).toHaveLength(11);
    expect(errors[10]).toBe('… e mais 5 problemas.');
  });

  it('cita o título da tarefa no erro de coerência', () => {
    const r = raw();
    r.tasks[0].doneAt = T0;
    expectError(r, 'Tarefa 1 ("Mandar o relatório")');
  });
});

describe('checkImportAllowed', () => {
  it('permite com o banco vazio', () => {
    expect(checkImportAllowed({ tasks: 0, taskEvents: 0, contracts: 0 }).ok).toBe(true);
  });

  it('recusa com tarefas', () => {
    const r = checkImportAllowed({ tasks: 3, taskEvents: 5, contracts: 0 });
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toMatch(/já tem dados \(3 tarefas\)/);
    expect(!r.ok && r.error).toMatch(/só pode ser importado com o app vazio/);
  });

  it('recusa com uma tarefa (singular)', () => {
    const r = checkImportAllowed({ tasks: 1, taskEvents: 0, contracts: 0 });
    expect(!r.ok && r.error).toMatch(/\(1 tarefa\)/);
  });

  it('recusa com contrato, mesmo sem tarefas', () => {
    const r = checkImportAllowed({ tasks: 0, taskEvents: 0, contracts: 1 });
    expect(!r.ok && r.error).toMatch(/\(contrato assinado\)/);
  });

  it('recusa com histórico de tarefas sobrando', () => {
    const r = checkImportAllowed({ tasks: 0, taskEvents: 2, contracts: 0 });
    expect(!r.ok && r.error).toMatch(/\(histórico de tarefas\)/);
  });

  it('cita tarefas e contrato juntos', () => {
    const r = checkImportAllowed({ tasks: 2, taskEvents: 2, contracts: 1 });
    expect(!r.ok && r.error).toMatch(/\(2 tarefas e contrato assinado\)/);
  });
});

describe('backupFileName', () => {
  it('usa data e hora locais', () => {
    // 17/12/2026 12h00 UTC = 9h00 em Brasília.
    expect(backupFileName(T0, -180)).toBe('divida-backup-2026-12-17-0900.json');
  });

  it('vira o dia conforme o fuso', () => {
    const late = Date.UTC(2026, 11, 18, 2, 5); // 23h05 do dia 17 em Brasília
    expect(backupFileName(late, -180)).toBe('divida-backup-2026-12-17-2305.json');
    expect(backupFileName(late, 0)).toBe('divida-backup-2026-12-18-0205.json');
  });
});

describe('summarizeBackup', () => {
  it('conta tarefas e contratos com plural', () => {
    expect(summarizeBackup(sampleFile())).toBe('3 tarefas e 1 contrato');
    expect(summarizeBackup({ tasks: [], contracts: [] })).toBe('0 tarefas e 0 contratos');
  });
});

describe('formato 4 (categorias de apps, ADR 0015)', () => {
  it('ida e volta guarda categoryRules do contrato e appCategories', () => {
    const data = sampleData();
    data.contracts[0] = {
      ...data.contracts[0],
      categoryRules: [
        { category: 'game', when: 'always' },
        { category: 'social', when: 'debt' },
      ],
    };
    const file = buildBackup(data, T0);
    const r = parseBackup(serializeBackup(file));
    expect(r).toEqual({ ok: true, value: file });
    expect(r.ok && r.value.contracts[0].categoryRules).toHaveLength(2);
    expect(r.ok && r.value.appCategories).toHaveLength(2);
  });

  it('backup do formato 3 (sem categorias) importa com listas vazias', () => {
    const old = raw();
    old.formatVersion = 3;
    delete old.appCategories;
    const r = validateBackup(old);
    expect(r.ok && r.value.appCategories).toEqual([]);
    expect(r.ok && r.value.contracts[0].categoryRules).toBeUndefined();
  });

  it('recusa regra por categoria inválida ou repetida', () => {
    const a = raw();
    a.contracts[0].categoryRules = [{ category: 'musica', when: 'always' }];
    expectError(a, 'campo "categoryRules" tem regra por categoria inválida');
    const b = raw();
    b.contracts[0].categoryRules = [
      { category: 'game', when: 'always' },
      { category: 'game', when: 'debt' },
    ];
    expectError(b, 'campo "categoryRules" tem regra por categoria inválida');
  });

  it('recusa correção manual com categoria desconhecida e pacote repetido', () => {
    const a = raw();
    a.appCategories = [{ package: 'com.a', androidCategory: null, manualCategory: 'musica' }];
    expectError(a, 'campo "manualCategory" tem categoria inválida');
    const b = raw();
    b.appCategories = [
      { package: 'com.a', androidCategory: null, manualCategory: null },
      { package: 'com.a', androidCategory: 4, manualCategory: null },
    ];
    expectError(b, 'Categoria de app repetido');
  });
});

describe('formato 5 (limite de tempo por dia, ADR 0017)', () => {
  it('ida e volta guarda timeLimits do contrato', () => {
    const data = sampleData();
    data.contracts[0] = {
      ...data.contracts[0],
      timeLimits: [
        {
          id: 'app:com.instagram.android',
          targets: [
            {
              packageName: 'com.instagram.android',
              label: 'Instagram',
              scope: 'short_video',
            },
          ],
          dailyMs: 10 * 60 * 1000,
        },
        {
          id: 'lim:k1',
          name: 'Jogos e vídeo',
          targets: [{ category: 'game' }, { category: 'video' }],
          dailyMs: 60 * 60 * 1000,
        },
      ],
    };
    const file = buildBackup(data, T0);
    const r = parseBackup(serializeBackup(file));
    expect(r).toEqual({ ok: true, value: file });
    expect(r.ok && r.value.contracts[0].timeLimits).toHaveLength(2);
  });

  it('limite gravado no formato antigo (um alvo) importa como limite de um alvo só', () => {
    const data = sampleData();
    const file = JSON.parse(serializeBackup(buildBackup(data, T0)));
    file.contracts[0].timeLimits = [{ target: { category: 'game' }, dailyMs: 60 * 60 * 1000 }];
    const r = parseBackup(JSON.stringify(file));
    expect(r.ok && r.value.contracts[0].timeLimits).toEqual([
      { id: 'cat:game', targets: [{ category: 'game' }], dailyMs: 60 * 60 * 1000 },
    ]);
  });

  it('backup do formato 4 (sem limites) importa sem timeLimits', () => {
    const old = raw();
    old.formatVersion = 4;
    const r = validateBackup(old);
    expect(r.ok && r.value.contracts[0].timeLimits).toBeUndefined();
  });

  it('recusa limite inválido ou repetido', () => {
    const a = raw();
    a.contracts[0].timeLimits = [{ target: { category: 'game' }, dailyMs: 5 }];
    expectError(a, 'campo "timeLimits" tem limite de tempo inválido ou repetido');
    const b = raw();
    b.contracts[0].timeLimits = [
      { target: { category: 'game' }, dailyMs: 600000 },
      { target: { category: 'game' }, dailyMs: 900000 },
    ];
    expectError(b, 'campo "timeLimits" tem limite de tempo inválido ou repetido');
  });
});
