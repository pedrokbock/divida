import { applySchedules } from '@/features/notifications';
import { refreshGuardSnapshot } from '@/features/tasks';
import { emitTasksChanged } from '@/features/tasks/events';

import { buildBackup, serializeBackup, type BackupData } from './format';
import { ImportNotAllowedError, countExisting, readAllForBackup, writeBackup } from './repository';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import { Share } from 'react-native';

import {
  MAX_BACKUP_FILE_BYTES,
  canImportNow,
  exportBackup,
  importBackup,
  importBackupFromFile,
  shareBackup,
  shareBackupAsText,
  type ExportedBackup,
} from './use-cases';
import { TASK_DEFAULTS, legacyRules } from '@/core/rules-engine';

// jest.mock abaixo é içado pro topo pelo babel-jest, antes desses imports.

const mockFiles: { name: string; content: string; fail: boolean }[] = [];
let mockFailWrite = false;
/** Conteúdo dos arquivos escolhidos no seletor, por URI. */
const mockPicked: Record<string, string> = {};

jest.mock('expo-file-system', () => ({
  Paths: { document: { uri: 'file:///docs/' } },
  File: class {
    name: string;
    uri: string;
    // new File(pasta, nome) pra gravar; new File(uri) pra ler o escolhido.
    constructor(dirOrUri: unknown, name?: string) {
      this.name = name ?? String(dirOrUri);
      this.uri = name === undefined ? String(dirOrUri) : `file:///docs/${name}`;
    }
    async text() {
      if (!(this.uri in mockPicked)) throw new Error('arquivo sumiu');
      return mockPicked[this.uri];
    }
    async write(content: string) {
      if (mockFailWrite) throw new Error('sem espaço');
      mockFiles.push({ name: this.name, content, fail: false });
    }
  },
}));

jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('@/data/db', () => ({ db: {} }));
jest.mock('./repository', () => ({
  ...jest.requireActual('./repository'),
  readAllForBackup: jest.fn(),
  countExisting: jest.fn(),
  writeBackup: jest.fn(),
}));
jest.mock('@/features/tasks', () => ({ refreshGuardSnapshot: jest.fn() }));
jest.mock('@/features/tasks/events', () => ({ emitTasksChanged: jest.fn() }));
jest.mock('@/features/notifications', () => ({ applySchedules: jest.fn() }));
jest.mock('@/lib/clock', () => ({ now: () => mockNow, utcOffset: () => -180 }));
jest.mock('@/lib/id', () => ({ newId: () => 'novo-id' }));

const mockNow = Date.UTC(2026, 11, 17, 18, 30); // 15h30 em Brasília
const NOW = mockNow;

const readAll = readAllForBackup as jest.MockedFunction<typeof readAllForBackup>;
const counts = countExisting as jest.MockedFunction<typeof countExisting>;
const write = writeBackup as jest.MockedFunction<typeof writeBackup>;
const refresh = refreshGuardSnapshot as jest.MockedFunction<typeof refreshGuardSnapshot>;
const emit = emitTasksChanged as jest.MockedFunction<typeof emitTasksChanged>;
const schedules = applySchedules as jest.MockedFunction<typeof applySchedules>;

const data: BackupData = {
  projects: [],
  sections: [],
  labels: [],
  taskLabels: [],
  tasks: [
    {
      ...TASK_DEFAULTS,
      id: 't1',
      title: 'Estudar',
      kind: 'end_of_day',
      dueAt: NOW + 1000,
      status: 'open',
      doneAt: null,
      archivedAt: null,
      archiveReason: null,
      reschedules: 0,
      createdAt: NOW - 1000,
    },
  ],
  taskEvents: [{ id: 'e1', taskId: 't1', type: 'created', at: NOW - 1000, meta: null }],
  absenceDebts: [],
  appCategories: [],
  contracts: [
    {
      id: 'c1',
      rules: legacyRules(['tiktok'], []),
      effectiveAt: NOW - 1000,
      lockedUntil: NOW + 1000,
      createdAt: NOW - 1000,
    },
  ],
  guardEvents: [],
  usageDaily: [],
  settings: { notifications: '{}', 'guard.timeline_version': '7' },
};

const sharingAvailable = Sharing.isAvailableAsync as jest.MockedFunction<
  typeof Sharing.isAvailableAsync
>;
const shareFile = Sharing.shareAsync as jest.MockedFunction<typeof Sharing.shareAsync>;
// O preset do jest-expo já traz o react-native; o Share é espionado.
const shareText = jest.spyOn(Share, 'share');
const pick = DocumentPicker.getDocumentAsync as jest.MockedFunction<
  typeof DocumentPicker.getDocumentAsync
>;

const EMPTY = { tasks: 0, taskEvents: 0, contracts: 0 };

beforeEach(() => {
  mockFiles.length = 0;
  mockFailWrite = false;
  readAll.mockReset().mockResolvedValue(data);
  counts.mockReset().mockResolvedValue(EMPTY);
  write.mockReset().mockResolvedValue(undefined);
  refresh.mockReset().mockResolvedValue(undefined);
  emit.mockReset().mockResolvedValue(undefined);
  schedules.mockReset().mockResolvedValue(undefined);
  for (const k of Object.keys(mockPicked)) delete mockPicked[k];
  sharingAvailable.mockReset().mockResolvedValue(true);
  shareFile.mockReset().mockResolvedValue(undefined);
  shareText.mockReset().mockResolvedValue({ action: 'sharedAction', activityType: undefined });
  pick.mockReset();
});

describe('exportBackup', () => {
  it('grava o arquivo datado e devolve o texto', async () => {
    const r = await exportBackup();
    if (!r.ok) throw new Error(r.error);
    expect(r.value.fileName).toBe('divida-backup-2026-12-17-1530.json');
    expect(r.value.fileUri).toBe('file:///docs/divida-backup-2026-12-17-1530.json');
    expect(r.value.summary).toBe('1 tarefa e 1 contrato');
    expect(mockFiles).toHaveLength(1);
    expect(mockFiles[0].content).toBe(r.value.json);
    expect(JSON.parse(r.value.json)).toEqual(buildBackup(data, NOW));
  });

  it('não leva a chave do aparelho', async () => {
    const r = await exportBackup();
    expect(r.ok && JSON.parse(r.value.json).settings).toEqual({ notifications: '{}' });
  });

  it('se o arquivo falhar, ainda devolve o texto pra compartilhar', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    mockFailWrite = true;
    const r = await exportBackup();
    expect(r.ok && r.value.fileUri).toBeNull();
    expect(r.ok && r.value.json.length).toBeGreaterThan(0);
  });

  it('erro ao ler o banco vira mensagem', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    readAll.mockRejectedValue(new Error('banco travado'));
    expect(await exportBackup()).toEqual({
      ok: false,
      error: 'Não foi possível ler os dados pra gerar o backup.',
    });
  });
});

describe('canImportNow', () => {
  it('permite com o banco vazio', async () => {
    expect((await canImportNow()).ok).toBe(true);
  });

  it('recusa com dados', async () => {
    counts.mockResolvedValue({ tasks: 2, taskEvents: 2, contracts: 1 });
    const r = await canImportNow();
    expect(!r.ok && r.error).toMatch(/já tem dados/);
  });
});

describe('importBackup', () => {
  const text = serializeBackup(buildBackup(data, NOW));

  it('grava, recompila o bloqueio, avisa as telas e reagenda notificações', async () => {
    const r = await importBackup(text);
    expect(r).toEqual({ ok: true, value: '1 tarefa e 1 contrato' });
    expect(write).toHaveBeenCalledTimes(1);
    const [backup, event] = write.mock.calls[0];
    expect(backup.tasks).toEqual(data.tasks);
    expect(backup.settings).toEqual({ notifications: '{}' });
    expect(event).toEqual({ id: 'novo-id', at: NOW });
    expect(refresh).toHaveBeenCalled();
    expect(emit).toHaveBeenCalled();
    expect(schedules).toHaveBeenCalled();
  });

  it('JSON inválido não chega no banco', async () => {
    const r = await importBackup('{ isso não é json');
    expect(!r.ok && r.error).toMatch(/não é um JSON válido/);
    expect(write).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });

  it('erros de validação vêm juntos, um por linha', async () => {
    const bad = JSON.parse(text);
    bad.tasks[0].kind = 'x';
    bad.contracts[0].rules = 'y';
    const r = await importBackup(JSON.stringify(bad));
    expect(!r.ok && r.error.split('\n').length).toBeGreaterThanOrEqual(2);
    expect(write).not.toHaveBeenCalled();
  });

  it('recusa com dados no aparelho, sem gravar nada', async () => {
    counts.mockResolvedValue({ tasks: 1, taskEvents: 1, contracts: 0 });
    const r = await importBackup(text);
    expect(!r.ok && r.error).toMatch(/só pode ser importado com o app vazio/);
    expect(write).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
    expect(emit).not.toHaveBeenCalled();
  });

  it('recusa se os dados aparecerem durante a gravação (conferência na transação)', async () => {
    write.mockRejectedValue(new ImportNotAllowedError('Este aparelho já tem dados (1 tarefa).'));
    const r = await importBackup(text);
    expect(r).toEqual({ ok: false, error: 'Este aparelho já tem dados (1 tarefa).' });
    expect(refresh).not.toHaveBeenCalled();
  });

  it('falha na gravação avisa que nada mudou', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    write.mockRejectedValue(new Error('UNIQUE constraint failed'));
    const r = await importBackup(text);
    expect(!r.ok && r.error).toMatch(/Nada foi alterado/);
    expect(refresh).not.toHaveBeenCalled();
  });

  it('falha ao reagendar notificações não desfaz o import', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    schedules.mockRejectedValue(new Error('sem permissão'));
    expect((await importBackup(text)).ok).toBe(true);
  });
});

describe('shareBackup', () => {
  const exported: ExportedBackup = {
    json: '{"app":"divida"}',
    fileName: 'divida-backup-2026-12-17-1530.json',
    fileUri: 'file:///docs/divida-backup-2026-12-17-1530.json',
    summary: '1 tarefa e 1 contrato',
  };

  it('compartilha o arquivo como application/json', async () => {
    expect(await shareBackup(exported)).toBe('file');
    expect(shareFile).toHaveBeenCalledWith(
      exported.fileUri,
      expect.objectContaining({ mimeType: 'application/json' }),
    );
    expect(shareText).not.toHaveBeenCalled();
  });

  it('sem compartilhamento de arquivo, cai pro texto', async () => {
    sharingAvailable.mockResolvedValue(false);
    expect(await shareBackup(exported)).toBe('text');
    expect(shareFile).not.toHaveBeenCalled();
    expect(shareText).toHaveBeenCalledWith({ title: exported.fileName, message: exported.json });
  });

  it('se o arquivo falhar, cai pro texto', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    shareFile.mockRejectedValue(new Error('sem app'));
    expect(await shareBackup(exported)).toBe('text');
  });

  it('sem arquivo gravado, vai direto como texto', async () => {
    expect(await shareBackup({ ...exported, fileUri: null })).toBe('text');
    expect(sharingAvailable).not.toHaveBeenCalled();
  });

  it('se nem o texto der, avisa', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    shareText.mockRejectedValue(new Error('falhou'));
    expect(await shareBackupAsText(exported)).toBe('failed');
  });
});

describe('importBackupFromFile', () => {
  const text = serializeBackup(buildBackup(data, NOW));
  const asset = (uri: string, size?: number) => ({
    canceled: false as const,
    assets: [{ uri, name: 'backup.json', size, mimeType: 'application/json', lastModified: 0 }],
  });

  it('abre o seletor com JSON e qualquer arquivo, copiando pro cache', async () => {
    pick.mockResolvedValue({ canceled: true, assets: null });
    await importBackupFromFile();
    expect(pick).toHaveBeenCalledWith(
      expect.objectContaining({
        type: ['application/json', '*/*'],
        copyToCacheDirectory: true,
      }),
    );
  });

  it('cancelar devolve null sem gravar', async () => {
    pick.mockResolvedValue({ canceled: true, assets: null });
    expect(await importBackupFromFile()).toBeNull();
    expect(write).not.toHaveBeenCalled();
  });

  it('lê o arquivo e importa', async () => {
    mockPicked['file:///cache/b.json'] = text;
    pick.mockResolvedValue(asset('file:///cache/b.json', text.length));
    expect(await importBackupFromFile()).toEqual({ ok: true, value: '1 tarefa e 1 contrato' });
    expect(write).toHaveBeenCalledTimes(1);
    expect(refresh).toHaveBeenCalled();
  });

  it('arquivo com dados no aparelho é recusado pela mesma regra', async () => {
    counts.mockResolvedValue({ tasks: 1, taskEvents: 0, contracts: 0 });
    mockPicked['file:///cache/b.json'] = text;
    pick.mockResolvedValue(asset('file:///cache/b.json'));
    const r = await importBackupFromFile();
    expect(r && !r.ok && r.error).toMatch(/só pode ser importado com o app vazio/);
    expect(write).not.toHaveBeenCalled();
  });

  it('arquivo inválido passa pela mesma validação', async () => {
    mockPicked['file:///cache/foto.json'] = '{"app":"outro"}';
    pick.mockResolvedValue(asset('file:///cache/foto.json'));
    const r = await importBackupFromFile();
    expect(r && !r.ok && r.error).toBe('Este arquivo não é um backup do Dívida.');
    expect(write).not.toHaveBeenCalled();
  });

  it('recusa arquivo grande demais sem ler', async () => {
    pick.mockResolvedValue(asset('file:///cache/video.mp4', MAX_BACKUP_FILE_BYTES + 1));
    const r = await importBackupFromFile();
    expect(r && !r.ok && r.error).toMatch(/grande demais/);
  });

  it('erro ao ler o arquivo vira mensagem', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    pick.mockResolvedValue(asset('file:///cache/sumiu.json'));
    const r = await importBackupFromFile();
    expect(r).toEqual({ ok: false, error: 'Não foi possível ler o arquivo escolhido.' });
  });
});
