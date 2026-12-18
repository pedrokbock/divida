// API do backup em JSON para as telas.
// format.ts: formato, validação e a regra do import (puros, testados);
// repository.ts: leitura e gravação no banco; use-cases.ts: exportar e importar.
export { BACKUP_FORMAT_VERSION } from './format';
export {
  canImportNow,
  exportBackup,
  importBackup,
  importBackupFromFile,
  shareBackup,
  shareBackupAsText,
  type ExportedBackup,
  type ShareOutcome,
} from './use-cases';
