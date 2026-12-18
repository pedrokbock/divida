// Casos de uso do backup: exportar (gera o arquivo e o texto) e importar (valida,
// confere a regra do banco vazio, grava numa transação e recompila o bloqueio).
// Compartilhar vai como arquivo (expo-sharing); o texto pelo Share do RN é a alternativa.
// Importar aceita arquivo escolhido (expo-document-picker) ou texto colado: os dois
// passam por importBackup, com a mesma validação e a mesma regra do banco vazio.
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Share } from 'react-native';

import type { Result } from '@/core/rules-engine';
import { applySchedules } from '@/features/notifications';
import { refreshGuardSnapshot } from '@/features/tasks';
import { emitTasksChanged } from '@/features/tasks/events';
import { now as clockNow, utcOffset } from '@/lib/clock';
import { newId } from '@/lib/id';

import {
  backupFileName,
  buildBackup,
  checkImportAllowed,
  parseBackup,
  serializeBackup,
  summarizeBackup,
} from './format';
import { ImportNotAllowedError, countExisting, readAllForBackup, writeBackup } from './repository';

export interface ExportedBackup {
  /** Conteúdo do arquivo (pra compartilhar como texto). */
  json: string;
  fileName: string;
  /** URI do arquivo gravado na pasta de documentos do app, ou null se não deu pra gravar. */
  fileUri: string | null;
  summary: string;
}

/**
 * Lê o banco, monta o backup e grava em documentos/divida-backup-AAAA-MM-DD-HHMM.json.
 * Se a gravação do arquivo falhar, o texto continua disponível pra compartilhar.
 */
export async function exportBackup(): Promise<Result<ExportedBackup>> {
  let json: string;
  let fileName: string;
  let summary: string;
  try {
    const at = clockNow();
    const backup = buildBackup(await readAllForBackup(), at);
    json = serializeBackup(backup);
    fileName = backupFileName(at, utcOffset(at));
    summary = summarizeBackup(backup);
  } catch (e) {
    console.warn('[backup] falha ao ler o banco', e);
    return { ok: false, error: 'Não foi possível ler os dados pra gerar o backup.' };
  }

  let fileUri: string | null = null;
  try {
    const file = new File(Paths.document, fileName);
    await file.write(json);
    fileUri = file.uri;
  } catch (e) {
    console.warn('[backup] falha ao gravar o arquivo', e);
  }
  return { ok: true, value: { json, fileName, fileUri, summary } };
}

/** O import é permitido agora? (Pra tela avisar antes de o usuário colar tudo.) */
export async function canImportNow(): Promise<Result> {
  try {
    return checkImportAllowed(await countExisting());
  } catch (e) {
    console.warn('[backup] falha ao contar os dados', e);
    return { ok: false, error: 'Não foi possível ler o banco local.' };
  }
}

/** Valida e importa o texto do backup. Devolve o resumo do que entrou. */
export async function importBackup(text: string): Promise<Result<string>> {
  const parsed = parseBackup(text);
  if (!parsed.ok) return { ok: false, error: parsed.errors.join('\n') };
  const backup = parsed.value;

  const allowed = await canImportNow();
  if (!allowed.ok) return allowed;

  try {
    await writeBackup(backup, { id: newId(), at: clockNow() });
  } catch (e) {
    if (e instanceof ImportNotAllowedError) return { ok: false, error: e.message };
    console.warn('[backup] falha ao gravar o backup', e);
    return {
      ok: false,
      error: 'Não foi possível gravar o backup. Nada foi alterado; tente de novo.',
    };
  }

  // Já está gravado: daqui em diante, falha vira log (refresh e notificações não rejeitam).
  await refreshGuardSnapshot();
  await emitTasksChanged();
  try {
    await applySchedules();
  } catch (e) {
    console.warn('[backup] falha ao reagendar as notificações', e);
  }
  return { ok: true, value: summarizeBackup(backup) };
}

/** Tipo MIME do arquivo de backup. */
export const BACKUP_MIME_TYPE = 'application/json';

/** Arquivo maior que isso não é backup do Dívida (evita travar lendo um vídeo por engano). */
export const MAX_BACKUP_FILE_BYTES = 20 * 1024 * 1024;

/** Como o backup saiu: como arquivo, como texto, ou não saiu. */
export type ShareOutcome = 'file' | 'text' | 'failed';

/**
 * Compartilha o arquivo .json. Se não houver arquivo, se o compartilhamento de
 * arquivo não estiver disponível ou se falhar, cai pro texto (Share do RN).
 */
export async function shareBackup(backup: ExportedBackup): Promise<ShareOutcome> {
  if (backup.fileUri) {
    try {
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(backup.fileUri, {
          mimeType: BACKUP_MIME_TYPE,
          dialogTitle: 'Guardar o backup do Dívida',
        });
        return 'file';
      }
    } catch (e) {
      console.warn('[backup] falha ao compartilhar o arquivo; tentando como texto', e);
    }
  }
  return shareBackupAsText(backup);
}

/** Compartilha o conteúdo como texto (alternativa quando o arquivo não dá). */
export async function shareBackupAsText(backup: ExportedBackup): Promise<ShareOutcome> {
  try {
    await Share.share({ title: backup.fileName, message: backup.json });
    return 'text';
  } catch (e) {
    console.warn('[backup] falha ao compartilhar o texto', e);
    return 'failed';
  }
}

/**
 * Abre o seletor de arquivos, lê o escolhido e importa (mesma validação e mesma
 * regra do banco vazio do texto colado). null = o usuário cancelou.
 */
export async function importBackupFromFile(): Promise<Result<string> | null> {
  let text: string;
  try {
    const picked = await DocumentPicker.getDocumentAsync({
      type: [BACKUP_MIME_TYPE, '*/*'],
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (picked.canceled) return null;
    const asset = picked.assets[0];
    if (!asset) return null;
    if (asset.size !== undefined && asset.size > MAX_BACKUP_FILE_BYTES) {
      return { ok: false, error: 'O arquivo é grande demais pra ser um backup do Dívida.' };
    }
    text = await new File(asset.uri).text();
  } catch (e) {
    console.warn('[backup] falha ao ler o arquivo escolhido', e);
    return { ok: false, error: 'Não foi possível ler o arquivo escolhido.' };
  }
  return importBackup(text);
}
