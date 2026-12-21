import Constants from 'expo-constants';
import { Stack, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { AppText, Button, Card } from '@/components/ui';
import { Space } from '@/constants/theme';
import type { Timeline, TimelineEntry } from '@/core/rules-engine';
import type { GuardEventRow } from '@/data/guard-events-repo';
import { getDeviceInfoSafe } from '@/features/guard/device-info';
import {
  describeEntry,
  eventTone,
  eventTypeLabel,
  formatEventTime,
  formatUtcOffset,
  PERMISSION_LABEL,
  summarizeMeta,
  timelineAt,
  type EventTone,
} from '@/features/guard/diagnostics';
import {
  compileCurrentTimeline,
  DIAGNOSTIC_EVENT_LIMIT,
  loadRecentEvents,
  loadStoredSnapshotVersion,
  readSnapshotFile,
  type SnapshotFileInfo,
} from '@/features/guard/diagnostics-data';
import { syncNativeGuardEvents } from '@/features/guard/events-sync';
import { guardNative } from '@/features/guard/native';
import { refreshGuardSnapshot } from '@/features/guard/snapshot';
import { PERMISSION_KEYS, useGuardStatus } from '@/hooks/use-guard-status';
import { now as clockNow, utcOffset } from '@/lib/clock';

interface Data {
  now: number;
  events: GuardEventRow[];
  file: SnapshotFileInfo;
  storedVersion: string | null;
  compiled: Timeline | null;
  compileError: string | null;
}

async function loadAll(): Promise<Data> {
  const now = clockNow();
  const [events, storedVersion, compiledResult] = await Promise.all([
    loadRecentEvents().catch(() => [] as GuardEventRow[]),
    loadStoredSnapshotVersion().catch(() => null),
    compileCurrentTimeline(now).then(
      (t) => ({ ok: true as const, t }),
      (e: unknown) => ({ ok: false as const, e }),
    ),
  ]);
  return {
    now,
    events,
    file: readSnapshotFile(),
    storedVersion,
    compiled: compiledResult.ok ? compiledResult.t : null,
    compileError: compiledResult.ok ? null : String(compiledResult.e),
  };
}

// Diagnóstico do bloqueio: permissões, serviço, eventos nativos, timeline e
// aparelho numa tela só, pra entender sem logcat por que algo não bloqueou.
export default function DiagnosticsScreen() {
  const guard = useGuardStatus();
  const [data, setData] = useState<Data | null>(null);
  const [busy, setBusy] = useState<'sync' | 'snapshot' | null>(null);
  const [foreground, setForeground] = useState<string | null | undefined>(undefined);

  const reload = useCallback(async () => {
    setData(await loadAll());
  }, []);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  async function syncNow() {
    setBusy('sync');
    try {
      await syncNativeGuardEvents();
      guard.refresh();
      await reload();
    } finally {
      setBusy(null);
    }
  }

  async function recompile() {
    setBusy('snapshot');
    try {
      await refreshGuardSnapshot();
      await reload();
    } finally {
      setBusy(null);
    }
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Diagnóstico do bloqueio' }} />

      {!guard.available ? (
        <Notice tone="danger" title="Módulo de bloqueio indisponível">
          O focus-guard não existe neste build: nada é bloqueado e os status abaixo aparecem como
          faltando.
        </Notice>
      ) : null}

      <Section title="Permissões e serviço">
        <Card style={styles.card}>
          {PERMISSION_KEYS.map(({ kind, key }) => {
            const granted = guard.permissions[key];
            return (
              <View key={kind} style={styles.row}>
                <AppText variant="bodyMedium" style={styles.rowLabel}>
                  {PERMISSION_LABEL[kind]}
                </AppText>
                {granted ? (
                  <AppText variant="label" color="success">
                    OK
                  </AppText>
                ) : (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${PERMISSION_LABEL[kind]}: falta. Abrir ajuste`}
                    onPress={() => guardNative.openPermissionSettings(kind)}
                    disabled={!guard.available}
                    hitSlop={Space.s3}
                    style={styles.action}
                  >
                    <AppText variant="label" color="danger">
                      Falta · abrir
                    </AppText>
                  </Pressable>
                )}
              </View>
            );
          })}
          <View style={styles.row}>
            <AppText variant="bodyMedium" style={styles.rowLabel}>
              Serviço de bloqueio
            </AppText>
            <AppText variant="label" color={guard.serviceRunning ? 'success' : 'danger'}>
              {guard.serviceRunning ? 'Rodando' : 'Parado'}
            </AppText>
          </View>
          <Button label="Atualizar status" variant="ghost" onPress={guard.refresh} />
        </Card>
      </Section>

      <Section
        title="Timeline"
        hint="O arquivo é o que o serviço lê de fato. A recompilada usa as tarefas e o contrato de agora; se as duas discordam, o snapshot está velho."
      >
        {data ? (
          <>
            <Card style={styles.card}>
              <AppText variant="bodyStrong">Arquivo do snapshot</AppText>
              <SnapshotFile file={data.file} storedVersion={data.storedVersion} now={data.now} />
              {data.file.state === 'present' && data.file.parse.ok ? (
                <TimelineNow timeline={data.file.parse.timeline} now={data.now} />
              ) : null}
            </Card>
            <Card style={styles.card}>
              <AppText variant="bodyStrong">Recompilada agora</AppText>
              {data.compiled ? (
                <TimelineNow timeline={data.compiled} now={data.now} />
              ) : (
                <AppText variant="caption" color="danger">
                  Falha ao compilar: {data.compileError}
                </AppText>
              )}
            </Card>
          </>
        ) : (
          <AppText variant="caption" color="textMuted">
            Carregando…
          </AppText>
        )}
        <Button
          label="Recompilar snapshot"
          variant="secondary"
          onPress={() => void recompile()}
          loading={busy === 'snapshot'}
          disabled={busy !== null}
        />
      </Section>

      <Section
        title="Eventos nativos"
        count={data?.events.length}
        hint={`Os ${DIAGNOSTIC_EVENT_LIMIT} mais recentes já copiados pro banco. Toque num evento pra ver o meta inteiro.`}
      >
        <Button
          label="Sincronizar agora"
          variant="secondary"
          onPress={() => void syncNow()}
          loading={busy === 'sync'}
          disabled={busy !== null}
        />
        {data && data.events.length === 0 ? (
          <AppText variant="caption" color="textMuted">
            Nenhum evento registrado ainda.
          </AppText>
        ) : null}
        {data?.events.map((event) => (
          <EventRow key={event.id} event={event} now={data.now} />
        ))}
      </Section>

      <Section
        title="Teste do app da frente"
        hint="Com o Acesso ao uso concedido, deve mostrar o pacote do próprio Dívida (ele está na frente agora)."
      >
        <Card style={styles.card}>
          <Button
            label="Qual app está na frente?"
            variant="secondary"
            onPress={() => setForeground(guardNative.getForegroundApp())}
            disabled={!guard.available}
          />
          {foreground !== undefined ? (
            <AppText selectable variant="caption" style={styles.mono}>
              {foreground ?? 'Nenhum app detectado (falta o Acesso ao uso?)'}
            </AppText>
          ) : null}
        </Card>
      </Section>

      <Section title="Aparelho">
        <Card style={styles.card}>{data ? <DeviceInfo now={data.now} /> : null}</Card>
      </Section>
    </Screen>
  );
}

function SnapshotFile({
  file,
  storedVersion,
  now,
}: {
  file: SnapshotFileInfo;
  storedVersion: string | null;
  now: number;
}) {
  const stored = `Última versão gravada pelo JS: ${storedVersion ?? 'nenhuma'}`;

  if (file.state === 'no_module') {
    return (
      <AppText variant="caption" color="danger">
        Sem módulo nativo: não há caminho de snapshot.
      </AppText>
    );
  }
  const path = (
    <AppText selectable variant="caption" color="textMuted" style={styles.mono}>
      {file.path}
    </AppText>
  );
  if (file.state === 'missing') {
    return (
      <>
        <AppText variant="caption" color="danger">
          Arquivo não existe: o serviço não bloqueia nada (falha aberta).
        </AppText>
        {path}
        <AppText variant="caption" color="textMuted">
          {stored}
        </AppText>
      </>
    );
  }
  if (file.state === 'unreadable') {
    return (
      <>
        <AppText variant="caption" color="danger">
          Não deu pra ler o arquivo: {file.error}
        </AppText>
        {path}
      </>
    );
  }
  return (
    <>
      {file.parse.ok ? (
        <AppText variant="caption">
          {`Existe · versão ${file.parse.timeline.version} · ${file.parse.timeline.entries.length} entradas · ${file.length} caracteres`}
        </AppText>
      ) : (
        <AppText variant="caption" color="danger">
          Existe mas é inválido ({file.parse.error}): o serviço não bloqueia nada.
        </AppText>
      )}
      {path}
      <AppText variant="caption" color="textMuted">
        {file.parse.ok
          ? `Gerado ${formatEventTime(file.parse.timeline.generatedAtWall, now)} · ${stored}`
          : stored}
      </AppText>
    </>
  );
}

function TimelineNow({ timeline, now }: { timeline: Timeline; now: number }) {
  const { current, next } = timelineAt(timeline, now);
  return (
    <View style={styles.timeline}>
      {current ? (
        <EntryBlock title="Agora" entry={current} now={now} />
      ) : (
        <AppText variant="caption" color="warning">
          Nenhuma entrada vale agora (todas no futuro): o serviço não bloqueia.
        </AppText>
      )}
      {next ? (
        <EntryBlock
          title={`Próxima mudança: ${formatEventTime(next.at, now)}`}
          entry={next}
          now={now}
        />
      ) : (
        <AppText variant="caption" color="textMuted">
          Nenhuma mudança prevista.
        </AppText>
      )}
    </View>
  );
}

function EntryBlock({ title, entry, now }: { title: string; entry: TimelineEntry; now: number }) {
  const summary = describeEntry(entry, now);
  return (
    <View style={styles.entry}>
      <AppText variant="bodyStrong">
        {title}:{' '}
        <AppText variant="bodyStrong" color={summary.blocked ? 'danger' : 'success'}>
          {summary.label}
        </AppText>
      </AppText>
      {summary.lines.map((line) => (
        <AppText key={line} selectable variant="caption" color="textMuted">
          {line}
        </AppText>
      ))}
    </View>
  );
}

function EventRow({ event, now }: { event: GuardEventRow; now: number }) {
  const [expanded, setExpanded] = useState(false);
  const meta = summarizeMeta(event.meta, now, expanded ? 0 : 140);
  const tone: EventTone = eventTone(event.type);
  return (
    <Card
      variant={tone === 'info' ? 'default' : 'tonal'}
      tone={tone === 'info' ? undefined : tone}
      onPress={() => setExpanded((v) => !v)}
      accessibilityLabel={`${eventTypeLabel(event.type)}, ${formatEventTime(event.at, now)}. ${expanded ? 'Recolher' : 'Expandir'}`}
      style={styles.event}
    >
      <View style={styles.row}>
        <AppText variant="bodyMedium" style={styles.rowLabel}>
          {eventTypeLabel(event.type)}
        </AppText>
        <AppText variant="caption" color="textMuted">
          {formatEventTime(event.at, now)}
        </AppText>
      </View>
      {meta ? (
        <AppText selectable={expanded} variant="caption" color="textMuted" style={styles.mono}>
          {meta}
        </AppText>
      ) : null}
      {expanded ? (
        <AppText selectable variant="caption" color="textMuted" style={styles.mono}>
          {`tipo: ${event.type}${event.meta ? `\nmeta: ${event.meta}` : ''}`}
        </AppText>
      ) : null}
    </Card>
  );
}

function DeviceInfo({ now }: { now: number }) {
  const device = getDeviceInfoSafe();
  const offset = utcOffset(now);
  let timezone = '?';
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? '?';
  } catch {
    // Intl incompleto: fica '?'.
  }
  const lines = [
    device.ok
      ? `${device.info.manufacturer} ${device.info.model}, Android ${device.info.release} (API ${device.info.sdk})`
      : `Aparelho: indisponível (${device.error})`,
    `Dívida ${Constants.expoConfig?.version ?? '?'}`,
    `Módulo nativo: ${guardNative.isAvailable() ? 'presente' : 'ausente'}`,
    `Fuso: ${timezone} (${formatUtcOffset(offset)})`,
    `Relógio na última leitura: ${formatEventTime(now, now)}`,
  ];
  return (
    <>
      {lines.map((line) => (
        <AppText key={line} selectable variant="caption">
          {line}
        </AppText>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  card: { gap: Space.s2 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Space.s2,
    minHeight: 48,
  },
  rowLabel: { flex: 1 },
  action: { minHeight: 48, justifyContent: 'center' },
  // Monoespaçada de propósito: caminhos e JSON precisam alinhar.
  mono: { fontFamily: 'monospace' },
  timeline: { gap: Space.s2 },
  entry: { gap: Space.s1 },
  event: { gap: Space.s1 },
});
