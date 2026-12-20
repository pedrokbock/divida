// Destino do deep link da tela de bloqueio: divida://resolver/<taskId>?acao=concluir|arquivar
// (contrato em docs/tela-de-bloqueio.md). Concluir ou arquivar com justificativa
// pelos casos de uso, que já recompilam o snapshot do bloqueio.
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { formatDistance } from '@/components/format';
import { Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { TextField } from '@/components/text-field';
import { ARCHIVE_REASON_MIN_LENGTH } from '@/core/rules-engine';
import {
  buildResolveView,
  paidMessage,
  parseAction,
  parseTaskId,
  reasonProgress,
  type ResolveOutcome,
} from '@/features/resolve/state';
import { archiveTask, completeTask, useDebt, useTask } from '@/features/tasks';
import { DisplayFont, Spacing } from '@/constants/theme';
import { useNow } from '@/hooks/use-now';
import { useTheme } from '@/hooks/use-theme';

const goToday = () => router.replace('/');

export default function ResolveScreen() {
  const params = useLocalSearchParams<{ id?: string; acao?: string }>();
  const id = parseTaskId(params.id);
  const action = parseAction(params.acao);
  const theme = useTheme();
  const task = useTask(id);
  const { overdue } = useDebt();
  const now = useNow(15_000);

  const [justResolved, setJustResolved] = useState<ResolveOutcome | null>(null);
  const [busy, setBusy] = useState<ResolveOutcome | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState('');

  const view = buildResolveView({
    task,
    action,
    now,
    justResolved,
    remainingOverdue: overdue.filter((t) => t.id !== id).length,
  });

  async function resolve(outcome: ResolveOutcome) {
    setBusy(outcome);
    setError(null);
    try {
      const result =
        outcome === 'done' ? await completeTask(id) : await archiveTask(id, reason.trim());
      if (result.ok) setJustResolved(outcome);
      else setError(result.error);
    } catch (e) {
      setError(`Algo deu errado: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(null);
    }
  }

  if (view.kind === 'loading') {
    return (
      <Screen>
        <ActivityIndicator accessibilityLabel="Carregando tarefa" style={styles.loading} />
      </Screen>
    );
  }

  if (view.kind === 'missing') {
    return (
      <Screen>
        <EmptyState
          title="Tarefa não encontrada"
          message="Ela pode já ter sido resolvida ou apagada. Veja o que resta no Hoje."
        >
          <Button label="Voltar pro Hoje" onPress={goToday} />
        </EmptyState>
      </Screen>
    );
  }

  if (view.kind === 'already') {
    return (
      <Screen>
        <Notice
          tone={view.outcome === 'done' ? 'success' : 'info'}
          title={view.outcome === 'done' ? 'Já está concluída' : 'Já está arquivada'}
        >
          {`"${view.title}" já foi resolvida. Não há mais nada a fazer com ela.`}
        </Notice>
        <Button label="Voltar pro Hoje" onPress={goToday} />
      </Screen>
    );
  }

  if (view.kind === 'paid') {
    const message = paidMessage(view.outcome, view.remaining);
    return (
      <Screen>
        <Notice tone={message.tone} title={message.title}>
          {message.body}
        </Notice>
        <Button label="Ir pro Hoje" onPress={goToday} />
      </Screen>
    );
  }

  const progress = reasonProgress(reason);
  const showComplete = view.mode === 'concluir' || view.mode === 'both';
  const showArchive = view.canArchive && (view.mode === 'arquivar' || view.mode === 'both');

  return (
    <Screen>
      <View style={styles.summary}>
        <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>
          {view.title}
        </Text>
        <Text style={[styles.due, { color: view.overdueMs !== null ? theme.danger : theme.text }]}>
          {view.overdueMs !== null
            ? `Venceu há ${formatDistance(now - view.overdueMs, now)}`
            : 'Ainda não venceu'}
        </Text>
      </View>

      {view.archiveUnavailable ? (
        <Notice tone="info" title="Só dá pra arquivar tarefa atrasada">
          Esta ainda não venceu. Conclua quando fizer.
        </Notice>
      ) : null}

      {error ? (
        <Notice tone="danger" title="Não deu certo">
          {error}
        </Notice>
      ) : null}

      {showComplete ? (
        <Button
          label="Concluir"
          onPress={() => void resolve('done')}
          loading={busy === 'done'}
          disabled={busy !== null}
        />
      ) : null}

      {showArchive ? (
        <Section
          title="Arquivar com justificativa"
          hint="A tarefa vai pros Acertos com o que você prometeu, quando venceu e o que você escrever aqui. Destrava, mas fica registrado."
        >
          <TextField
            label="Por que não foi feita?"
            placeholder="Seja honesto com você mesmo."
            value={reason}
            onChangeText={setReason}
            multiline
            maxLength={1000}
            helper={
              progress.enough
                ? `${progress.length}/${ARCHIVE_REASON_MIN_LENGTH}: pode arquivar`
                : `${progress.length}/${ARCHIVE_REASON_MIN_LENGTH}: faltam ${progress.missing} caracteres (sem contar espaços nas pontas)`
            }
            helperTone={progress.enough ? 'success' : 'default'}
          />
          <Button
            label="Arquivar com justificativa"
            variant="danger"
            onPress={() => void resolve('archived')}
            loading={busy === 'archived'}
            disabled={!progress.enough || busy !== null}
          />
        </Section>
      ) : null}

      <Button label="Agora não" variant="ghost" onPress={goToday} disabled={busy !== null} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: Spacing.six },
  summary: { gap: Spacing.one },
  title: { fontSize: 26, fontFamily: DisplayFont.bold, lineHeight: 32, letterSpacing: -0.4 },
  due: { fontSize: 16, fontWeight: 600 },
});
