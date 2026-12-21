import { Stack } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { TextField } from '@/components/text-field';
import { AppText, Button } from '@/components/ui';
import {
  canImportNow,
  exportBackup,
  importBackup,
  importBackupFromFile,
  shareBackup,
  shareBackupAsText,
  type ExportedBackup,
  type ShareOutcome,
} from '@/features/backup';
import type { Result } from '@/core/rules-engine';

type ImportState =
  | { kind: 'checking' }
  | { kind: 'blocked'; reason: string }
  | { kind: 'ready' }
  | { kind: 'done'; summary: string };

type Busy = null | 'file' | 'text';

// Backup em JSON: exportar (arquivo na pasta do app, compartilhado como arquivo) e
// importar escolhendo o arquivo ou colando o texto. O import só vale com o app
// vazio (ver features/backup).
export default function BackupScreen() {
  const [exported, setExported] = useState<ExportedBackup | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [shareOutcome, setShareOutcome] = useState<ShareOutcome | null>(null);

  const [importState, setImportState] = useState<ImportState>({ kind: 'checking' });
  const [text, setText] = useState('');
  const [busy, setBusy] = useState<Busy>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const checkImport = useCallback(async () => {
    const r = await canImportNow();
    setImportState(r.ok ? { kind: 'ready' } : { kind: 'blocked', reason: r.error });
  }, []);

  useEffect(() => {
    let alive = true;
    void canImportNow().then((r) => {
      if (alive) setImportState(r.ok ? { kind: 'ready' } : { kind: 'blocked', reason: r.error });
    });
    return () => {
      alive = false;
    };
  }, []);

  const onExport = useCallback(async () => {
    setExporting(true);
    setExportError(null);
    setShareOutcome(null);
    const r = await exportBackup();
    setExporting(false);
    if (!r.ok) {
      setExportError(r.error);
      return;
    }
    setExported(r.value);
    setShareOutcome(await shareBackup(r.value));
  }, []);

  /** Resultado de um import (arquivo ou texto). null = cancelado. */
  const finishImport = useCallback(
    (r: Result<string> | null) => {
      if (r === null) return;
      if (!r.ok) {
        setImportError(r.error);
        // Pode ter aparecido dado no meio do caminho: confere de novo.
        void checkImport();
        return;
      }
      setText('');
      setImportState({ kind: 'done', summary: r.value });
    },
    [checkImport],
  );

  const onPickFile = useCallback(async () => {
    setBusy('file');
    setImportError(null);
    const r = await importBackupFromFile();
    setBusy(null);
    finishImport(r);
  }, [finishImport]);

  const onImportText = useCallback(async () => {
    setBusy('text');
    setImportError(null);
    const r = await importBackup(text);
    setBusy(null);
    finishImport(r);
  }, [text, finishImport]);

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Backup' }} />

      <Section
        title="Exportar"
        hint="Gera um arquivo JSON com tarefas, histórico, acertos, contratos, log de guarda e ajustes."
      >
        <Button
          label="Exportar backup"
          onPress={() => void onExport()}
          loading={exporting}
          variant="primary"
        />
        {exportError ? (
          <Notice tone="danger" title="Não deu pra exportar">
            {exportError}
          </Notice>
        ) : null}
        {exported ? (
          <>
            <Notice tone={shareOutcome === 'failed' ? 'warning' : 'success'} title="Backup gerado">
              {exportMessage(exported, shareOutcome)}
            </Notice>
            <Button
              label="Compartilhar arquivo de novo"
              variant="secondary"
              onPress={() => void shareBackup(exported).then(setShareOutcome)}
            />
            <Button
              label="Compartilhar como texto"
              variant="ghost"
              onPress={() => void shareBackupAsText(exported).then(setShareOutcome)}
            />
          </>
        ) : null}
      </Section>

      <Section title="Importar">
        {importState.kind === 'checking' ? (
          <AppText variant="body" color="textMuted">
            Conferindo os dados…
          </AppText>
        ) : null}

        {importState.kind === 'blocked' ? (
          <Notice tone="warning" title="Importar não está disponível">
            {importState.reason}
          </Notice>
        ) : null}

        {importState.kind === 'done' ? (
          <Notice tone="success" title="Backup importado">
            {`${importState.summary} restaurados. O bloqueio já foi recalculado com os dados do backup.`}
          </Notice>
        ) : null}

        {importState.kind === 'ready' ? (
          <>
            <AppText variant="body" color="textMuted">
              Só funciona com o app vazio (aparelho novo ou reinstalado). Escolha o arquivo .json
              que você exportou.
            </AppText>
            <Button
              label="Escolher arquivo"
              onPress={() => void onPickFile()}
              loading={busy === 'file'}
              disabled={busy !== null}
            />
            {importError ? (
              <Notice tone="danger" title="Não deu pra importar">
                {importError}
              </Notice>
            ) : null}
            <AppText variant="body" color="textMuted">
              Ou cole abaixo o texto inteiro do backup.
            </AppText>
            <TextField
              label="Conteúdo do backup"
              value={text}
              onChangeText={setText}
              multiline
              autoCapitalize="none"
              autoCorrect={false}
              spellCheck={false}
              placeholder='{ "app": "divida", ... }'
            />
            <Button
              label="Importar texto colado"
              variant="secondary"
              onPress={() => void onImportText()}
              loading={busy === 'text'}
              disabled={busy !== null || text.trim() === ''}
            />
          </>
        ) : null}
      </Section>
    </Screen>
  );
}

function exportMessage(backup: ExportedBackup, outcome: ShareOutcome | null): string {
  const saved = backup.fileUri
    ? `Salvo como ${backup.fileName} na pasta do app, que some se o app for desinstalado.`
    : 'Não deu pra salvar o arquivo na pasta do app.';
  const shared =
    outcome === 'file'
      ? 'Guarde o arquivo fora do celular (Drive, e-mail, conversa com você mesmo).'
      : outcome === 'text'
        ? 'Foi compartilhado como texto: guarde o texto inteiro fora do celular.'
        : outcome === 'failed'
          ? 'Não deu pra compartilhar. Tente de novo pelos botões abaixo.'
          : '';
  return [`${backup.summary}.`, saved, shared].filter(Boolean).join(' ');
}
