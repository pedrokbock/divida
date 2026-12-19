import Constants from 'expo-constants';
import { Stack, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { Spacing } from '@/constants/theme';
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
import { useTheme } from '@/hooks/use-theme';
import { now as clockNow, utcOffset } from '@/lib/clock';

type Theme = ReturnType<typeof useTheme>;

interface Data {
  now: number;
  events: GuardEventRow[];
  file: SnapshotFileInfo;
  storedVersion: string | null;
  compiled: Timeline | null;
  compileError: string | null;
}

function toneColor(theme: Theme, tone: EventTone): string {
  if (tone === 'info') return theme.textSecondary;
  return theme[tone];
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
  const theme = useTheme();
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

  const textStyle = { color: theme.text };
  const mutedStyle = { color: theme.textSecondary };
  const cardStyle = [styles.card, { backgroundColor: theme.backgroundElement }];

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
        <View style={cardStyle}>
          {PERMISSION_KEYS.map(({ kind, key }) => {
            const granted = guard.permissions[key];
            return (
              <View key={kind} style={styles.row}>
                <Text style={[styles.rowLabel, textStyle]}>{PERMISSION_LABEL[kind]}</Text>
                {granted ? (
                  <Text style={[styles.status, { color: theme.success }]}>OK</Text>
                ) : (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => guardNative.openPermissionSettings(kind)}
                    disabled={!guard.available}
                  >
                    <Text style={[styles.status, { color: theme.danger }]}>Falta · abrir</Text>
                  </Pressable>
                )}
              </View>
            );
          })}
          <View style={styles.row}>
            <Text style={[styles.rowLabel, textStyle]}>Serviço de bloqueio</Text>
            <Text
              style={[
                styles.status,
                { color: guard.serviceRunning ? theme.success : theme.danger },
              ]}
            >
              {guard.serviceRunning ? 'Rodando' : 'Parado'}
            </Text>
          </View>
          <Button label="Atualizar status" variant="ghost" onPress={guard.refresh} />
        </View>
      </Section>

      <Section
        title="Timeline"
        hint="O arquivo é o que o serviço lê de fato. A recompilada usa as tarefas e o contrato de agora; se as duas discordam, o snapshot está velho."
      >
        {data ? (
          <>
            <View style={cardStyle}>
              <Text style={[styles.cardTitle, textStyle]}>Arquivo do snapshot</Text>
              <SnapshotFile
                file={data.file}
                storedVersion={data.storedVersion}
                now={data.now}
                theme={theme}
              />
              {data.file.state === 'present' && data.file.parse.ok ? (
                <TimelineNow timeline={data.file.parse.timeline} now={data.now} theme={theme} />
              ) : null}
            </View>
            <View style={cardStyle}>
              <Text style={[styles.cardTitle, textStyle]}>Recompilada agora</Text>
              {data.compiled ? (
                <TimelineNow timeline={data.compiled} now={data.now} theme={theme} />
              ) : (
                <Text style={[styles.body, { color: theme.danger }]}>
                  Falha ao compilar: {data.compileError}
                </Text>
              )}
            </View>
          </>
        ) : (
          <Text style={[styles.body, mutedStyle]}>Carregando…</Text>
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
          <Text style={[styles.body, mutedStyle]}>Nenhum evento registrado ainda.</Text>
        ) : null}
        {data?.events.map((event) => (
          <EventRow key={event.id} event={event} now={data.now} theme={theme} />
        ))}
      </Section>

      <Section
        title="Teste do app da frente"
        hint="Com o Acesso ao uso concedido, deve mostrar o pacote do próprio Dívida (ele está na frente agora)."
      >
        <View style={cardStyle}>
          <Button
            label="Qual app está na frente?"
            variant="secondary"
            onPress={() => setForeground(guardNative.getForegroundApp())}
            disabled={!guard.available}
          />
          {foreground !== undefined ? (
            <Text selectable style={[styles.mono, textStyle]}>
              {foreground ?? 'Nenhum app detectado (falta o Acesso ao uso?)'}
            </Text>
          ) : null}
        </View>
      </Section>

      <Section title="Aparelho">
        <View style={cardStyle}>{data ? <DeviceInfo now={data.now} theme={theme} /> : null}</View>
      </Section>
    </Screen>
  );
}

function SnapshotFile({
  file,
  storedVersion,
  now,
  theme,
}: {
  file: SnapshotFileInfo;
  storedVersion: string | null;
  now: number;
  theme: Theme;
}) {
  const muted = { color: theme.textSecondary };
  const stored = `Última versão gravada pelo JS: ${storedVersion ?? 'nenhuma'}`;

  if (file.state === 'no_module') {
    return (
      <Text style={[styles.body, { color: theme.danger }]}>
        Sem módulo nativo: não há caminho de snapshot.
      </Text>
    );
  }
  const path = (
    <Text selectable style={[styles.mono, muted]}>
      {file.path}
    </Text>
  );
  if (file.state === 'missing') {
    return (
      <>
        <Text style={[styles.body, { color: theme.danger }]}>
          Arquivo não existe: o serviço não bloqueia nada (falha aberta).
        </Text>
        {path}
        <Text style={[styles.body, muted]}>{stored}</Text>
      </>
    );
  }
  if (file.state === 'unreadable') {
    return (
      <>
        <Text style={[styles.body, { color: theme.danger }]}>
          Não deu pra ler o arquivo: {file.error}
        </Text>
        {path}
      </>
    );
  }
  return (
    <>
      {file.parse.ok ? (
        <Text style={[styles.body, { color: theme.text }]}>
          {`Existe · versão ${file.parse.timeline.version} · ${file.parse.timeline.entries.length} entradas · ${file.length} caracteres`}
        </Text>
      ) : (
        <Text style={[styles.body, { color: theme.danger }]}>
          Existe mas é inválido ({file.parse.error}): o serviço não bloqueia nada.
        </Text>
      )}
      {path}
      <Text style={[styles.body, muted]}>
        {file.parse.ok
          ? `Gerado ${formatEventTime(file.parse.timeline.generatedAtWall, now)} · ${stored}`
          : stored}
      </Text>
    </>
  );
}

function TimelineNow({ timeline, now, theme }: { timeline: Timeline; now: number; theme: Theme }) {
  const { current, next } = timelineAt(timeline, now);
  return (
    <View style={styles.timeline}>
      {current ? (
        <EntryBlock title="Agora" entry={current} now={now} theme={theme} />
      ) : (
        <Text style={[styles.body, { color: theme.warning }]}>
          Nenhuma entrada vale agora (todas no futuro): o serviço não bloqueia.
        </Text>
      )}
      {next ? (
        <EntryBlock
          title={`Próxima mudança: ${formatEventTime(next.at, now)}`}
          entry={next}
          now={now}
          theme={theme}
        />
      ) : (
        <Text style={[styles.body, { color: theme.textSecondary }]}>Nenhuma mudança prevista.</Text>
      )}
    </View>
  );
}

function EntryBlock({
  title,
  entry,
  now,
  theme,
}: {
  title: string;
  entry: TimelineEntry;
  now: number;
  theme: Theme;
}) {
  const summary = describeEntry(entry, now);
  return (
    <View style={styles.entry}>
      <Text style={[styles.body, { color: theme.text, fontWeight: 700 }]}>
        {title}:{' '}
        <Text style={{ color: summary.blocked ? theme.danger : theme.success }}>
          {summary.label}
        </Text>
      </Text>
      {summary.lines.map((line) => (
        <Text key={line} selectable style={[styles.body, { color: theme.textSecondary }]}>
          {line}
        </Text>
      ))}
    </View>
  );
}

function EventRow({ event, now, theme }: { event: GuardEventRow; now: number; theme: Theme }) {
  const [expanded, setExpanded] = useState(false);
  const meta = summarizeMeta(event.meta, now, expanded ? 0 : 140);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => setExpanded((v) => !v)}
      style={[
        styles.event,
        {
          backgroundColor: theme.backgroundElement,
          borderLeftColor: toneColor(theme, eventTone(event.type)),
        },
      ]}
    >
      <View style={styles.row}>
        <Text style={[styles.rowLabel, { color: theme.text }]}>{eventTypeLabel(event.type)}</Text>
        <Text style={[styles.time, { color: theme.textSecondary }]}>
          {formatEventTime(event.at, now)}
        </Text>
      </View>
      {meta ? (
        <Text selectable={expanded} style={[styles.mono, { color: theme.textSecondary }]}>
          {meta}
        </Text>
      ) : null}
      {expanded ? (
        <Text selectable style={[styles.mono, { color: theme.textSecondary }]}>
          {`tipo: ${event.type}${event.meta ? `\nmeta: ${event.meta}` : ''}`}
        </Text>
      ) : null}
    </Pressable>
  );
}

function DeviceInfo({ now, theme }: { now: number; theme: Theme }) {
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
        <Text key={line} selectable style={[styles.body, { color: theme.text }]}>
          {line}
        </Text>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  card: { padding: Spacing.three, borderRadius: 12, gap: Spacing.two },
  cardTitle: { fontSize: 16, fontWeight: 700 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.two,
  },
  rowLabel: { fontSize: 15, fontWeight: 600, flex: 1 },
  status: { fontSize: 14, fontWeight: 700 },
  body: { fontSize: 14, lineHeight: 20 },
  mono: { fontSize: 12, lineHeight: 17, fontFamily: 'monospace' },
  time: { fontSize: 12, fontFamily: 'monospace' },
  timeline: { gap: Spacing.two },
  entry: { gap: Spacing.one },
  event: {
    padding: Spacing.two,
    borderRadius: 8,
    borderLeftWidth: 4,
    gap: Spacing.one,
  },
});
