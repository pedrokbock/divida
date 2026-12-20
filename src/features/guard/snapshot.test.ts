// Gravação do snapshot: sistema de arquivos em memória, módulo nativo,
// repositórios e rules-engine entram como mocks.
import * as rules from '@/core/rules-engine';
import type { Task, Timeline } from '@/core/rules-engine';
import { getSetting, setSetting } from '@/data/settings-repo';
import { findOpenTasks } from '@/data/tasks-repo';
import { emitTasksChanged } from '@/features/tasks/events';

import { guardNative } from './native';
import {
  refreshGuardSnapshot,
  startGuardSnapshotSync,
  TIMELINE_VERSION_KEY,
  toFileUri,
} from './snapshot';

jest.mock('expo-file-system', () => {
  const files = new Map<string, string>();
  const ops: string[] = [];
  const dirname = (uri: string) => uri.slice(0, uri.lastIndexOf('/'));
  const join = (parts: unknown[]) =>
    parts.map((p) => (typeof p === 'string' ? p : (p as { uri: string }).uri)).join('/');
  class Directory {
    uri: string;
    constructor(...parts: unknown[]) {
      this.uri = join(parts);
    }
    create() {
      ops.push(`mkdir ${this.uri}`);
    }
  }
  class File {
    uri: string;
    constructor(...parts: unknown[]) {
      this.uri = join(parts);
    }
    get name() {
      return this.uri.slice(this.uri.lastIndexOf('/') + 1);
    }
    get parentDirectory() {
      return new Directory(dirname(this.uri));
    }
    get exists() {
      return files.has(this.uri);
    }
    textSync() {
      const content = files.get(this.uri);
      if (content === undefined) throw new Error('não existe');
      return content;
    }
    async write(content: string) {
      ops.push(`write ${this.uri}`);
      files.set(this.uri, content);
    }
    async move(target: File, options?: { overwrite?: boolean }) {
      if (files.has(target.uri) && !options?.overwrite) throw new Error('destino existe');
      ops.push(`move ${this.uri} -> ${target.uri}`);
      files.set(target.uri, files.get(this.uri)!);
      files.delete(this.uri);
    }
  }
  return { File, Directory, __files: files, __ops: ops };
});
jest.mock('./native', () => ({
  guardNative: { getTimelinePath: jest.fn(), notifyTimelineChanged: jest.fn() },
}));
jest.mock('@/data/settings-repo', () => ({ getSetting: jest.fn(), setSetting: jest.fn() }));
jest.mock('@/data/tasks-repo', () => ({ findOpenTasks: jest.fn() }));
jest.mock('@/features/calendar/cache', () => ({ loadFocusEvents: jest.fn(async () => []) }));
jest.mock('@/features/contract', () => ({ loadContracts: jest.fn(async () => []) }));
jest.mock('@/features/usage-control', () => ({
  loadUsageRules: jest.fn(async () => []),
  loadCategoryApps: jest.fn(async () => []),
  syncAppCategories: jest.fn(async () => undefined),
}));
jest.mock('@/lib/clock', () => ({ now: () => 1_000 }));
jest.mock('@/core/rules-engine', () => ({
  ...jest.requireActual('@/core/rules-engine'),
  compileTimeline: jest.fn(),
}));

const fs = jest.requireMock('expo-file-system') as {
  __files: Map<string, string>;
  __ops: string[];
};
const native = jest.mocked(guardNative);
const compile = jest.mocked(rules.compileTimeline);

const PATH = '/data/user/0/app/files/guard/timeline.json';
const URI = `file://${PATH}`;

const timeline = (version: number): Timeline => ({
  schemaVersion: 1,
  version,
  generatedAtWall: 1_000,
  friction: { delayMs: 10_000, graceMs: 900_000 },
  entries: [
    { at: 1_000, watchedPackages: [], blockedPackages: [], blockedContent: [], overdue: [] },
  ],
});

beforeEach(() => {
  jest.clearAllMocks();
  fs.__files.clear();
  fs.__ops.length = 0;
  native.getTimelinePath.mockReturnValue(PATH);
  jest.mocked(getSetting).mockResolvedValue(null);
  jest.mocked(findOpenTasks).mockResolvedValue([]);
  compile.mockImplementation((_t, _c, _n, version) => timeline(version));
});

describe('toFileUri', () => {
  it('caminho absoluto ganha file://; URI fica como está', () => {
    expect(toFileUri('/a/b.json')).toBe('file:///a/b.json');
    expect(toFileUri('file:///a/b.json')).toBe('file:///a/b.json');
  });
});

describe('refreshGuardSnapshot', () => {
  it('compila, grava no .tmp, move por cima e avisa o serviço', async () => {
    const tasks = [{ id: 't1' } as Task];
    jest.mocked(findOpenTasks).mockResolvedValue(tasks);
    await refreshGuardSnapshot();
    expect(compile).toHaveBeenCalledWith(tasks, [], 1_000, 1, [], [], []);
    expect(fs.__ops).toEqual([
      `mkdir ${URI.slice(0, URI.lastIndexOf('/'))}`,
      `write ${URI}.tmp`,
      `move ${URI}.tmp -> ${URI}`,
    ]);
    expect(JSON.parse(fs.__files.get(URI)!)).toEqual(timeline(1));
    expect(fs.__files.has(`${URI}.tmp`)).toBe(false);
    expect(setSetting).toHaveBeenCalledWith(TIMELINE_VERSION_KEY, '1');
    expect(native.notifyTimelineChanged).toHaveBeenCalledTimes(1);
  });

  it('versão maior que a do arquivo e que a guardada', async () => {
    fs.__files.set(URI, JSON.stringify(timeline(7)));
    jest.mocked(getSetting).mockResolvedValue('3');
    await refreshGuardSnapshot();
    expect(compile.mock.calls[0][3]).toBe(8);

    jest.mocked(getSetting).mockResolvedValue('20');
    await refreshGuardSnapshot();
    expect(compile.mock.calls[1][3]).toBe(21);
  });

  it('arquivo corrompido não impede gravar', async () => {
    fs.__files.set(URI, '{ quebrado');
    await refreshGuardSnapshot();
    expect(JSON.parse(fs.__files.get(URI)!).version).toBe(1);
  });

  it('sem módulo nativo não faz nada', async () => {
    native.getTimelinePath.mockReturnValue(null);
    await refreshGuardSnapshot();
    expect(compile).not.toHaveBeenCalled();
    expect(fs.__ops).toEqual([]);
    expect(native.notifyTimelineChanged).not.toHaveBeenCalled();
  });

  it('erro na compilação: loga, não rejeita e não mexe no arquivo', async () => {
    fs.__files.set(URI, JSON.stringify(timeline(4)));
    compile.mockImplementation(() => {
      throw new Error('regra quebrada');
    });
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    await expect(refreshGuardSnapshot()).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalled();
    expect(JSON.parse(fs.__files.get(URI)!).version).toBe(4);
    expect(native.notifyTimelineChanged).not.toHaveBeenCalled();
  });

  it('pedidos antes de começar se juntam na mesma gravação', async () => {
    const a = refreshGuardSnapshot();
    const b = refreshGuardSnapshot();
    expect(b).toBe(a);
    await a;
    expect(compile).toHaveBeenCalledTimes(1);
  });

  it('pedidos durante uma gravação se juntam numa só depois dela', async () => {
    let release!: () => void;
    jest
      .mocked(findOpenTasks)
      .mockImplementationOnce(
        () => new Promise<Task[]>((resolve) => (release = () => resolve([]))),
      );
    const a = refreshGuardSnapshot();
    // Espera a primeira gravação começar (ficar parada no findOpenTasks).
    while (!release) await Promise.resolve();
    const b = refreshGuardSnapshot();
    const c = refreshGuardSnapshot();
    expect(b).not.toBe(a);
    expect(c).toBe(b);
    release();
    await Promise.all([a, b, c]);
    expect(compile).toHaveBeenCalledTimes(2);
  });
});

describe('startGuardSnapshotSync', () => {
  it('inscreve uma vez só no aviso de tarefas mudaram', async () => {
    startGuardSnapshotSync();
    startGuardSnapshotSync();
    await emitTasksChanged();
    expect(compile).toHaveBeenCalledTimes(1);
  });
});
