import { router, Stack, useFocusEffect } from 'expo-router';
import type { GuardHealthInfo } from 'focus-guard';
import { useCallback, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { AppText, Button, Card } from '@/components/ui';
import { Space } from '@/constants/theme';
import { ABSENCE_THRESHOLD_MS } from '@/core/rules-engine';
import { getDeviceInfoSafe } from '@/features/guard/device-info';
import { permissionGuide, UNKNOWN_DEVICE } from '@/features/guard/permission-guide';
import { formatDurationMs } from '@/features/guard/diagnostics';
import { syncNativeGuardEvents } from '@/features/guard/events-sync';
import { evaluateAbsenceDebts, loadRecentOffIntervals } from '@/features/guard/health';
import {
  describeHeartbeat,
  describeInterval,
  heartbeatState,
  offCauseLabel,
  type IntervalRow,
} from '@/features/guard/health-view';
import { guardNative, NO_HEALTH } from '@/features/guard/native';
import { PERMISSION_KEYS, useGuardStatus } from '@/hooks/use-guard-status';
import { now as clockNow } from '@/lib/clock';

/** Espera curta antes de reler o estado do serviço (ele sobe e desce em segundo plano). */
const SERVICE_REFRESH_DELAY_MS = 600;

interface Data {
  now: number;
  health: GuardHealthInfo;
  rows: IntervalRow[];
}

async function loadData(): Promise<Data> {
  const now = clockNow();
  const recent = await loadRecentOffIntervals(now).catch(() => []);
  return {
    now,
    health: guardNative.getHealth(),
    rows: recent.map((r) => describeInterval(r.interval, r.verdict, r.charged)),
  };
}

// Saúde do bloqueio: passo a passo das permissões, estado do serviço, último
// batimento e intervalos desligados recentes. O diagnóstico detalhado fica numa
// tela à parte, a partir daqui. A notificação "Bloqueio desligado" abre esta tela.
export default function HealthScreen() {
  const guard = useGuardStatus();
  const [data, setData] = useState<Data | null>(null);
  const device = getDeviceInfoSafe();
  const deviceRef = device.ok
    ? { manufacturer: device.info.manufacturer, sdk: device.info.sdk }
    : UNKNOWN_DEVICE;

  const reload = useCallback(async () => {
    await syncNativeGuardEvents();
    await evaluateAbsenceDebts();
    setData(await loadData());
  }, []);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  function refreshAll() {
    guard.refresh();
    void reload();
  }

  function startService() {
    guardNative.startService();
    refreshAll();
    setTimeout(refreshAll, SERVICE_REFRESH_DELAY_MS);
  }

  function confirmStop() {
    Alert.alert(
      'Parar o bloqueio?',
      `Com contrato ativo, bloqueio parado por mais de ${formatDurationMs(ABSENCE_THRESHOLD_MS)} de uso do celular vira uma dívida por ausência.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Parar',
          style: 'destructive',
          onPress: () => {
            guardNative.stopService();
            refreshAll();
            setTimeout(refreshAll, SERVICE_REFRESH_DELAY_MS);
          },
        },
      ],
    );
  }

  const health = data?.health ?? NO_HEALTH;
  const now = data?.now ?? clockNow();
  const hbWall = health.heartbeat?.wall ?? null;
  const hb = heartbeatState(hbWall, now);
  const steps = PERMISSION_KEYS.map((p) => ({ ...p, granted: guard.permissions[p.key] }));
  const pending = steps.filter((s) => !s.granted);
  const ok = guard.available && guard.serviceRunning && pending.length === 0;

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Saúde do bloqueio' }} />

      {!guard.available ? (
        <Notice tone="danger" title="Módulo de bloqueio indisponível">
          O módulo nativo focus-guard não existe neste build (web, testes ou build antigo). Instale
          o development build mais recente com npm run android. Enquanto isso, nada é bloqueado.
        </Notice>
      ) : health.open.length > 0 || !guard.serviceRunning ? (
        <Notice tone="danger" strong title="Bloqueio desligado">
          {[
            ...health.open.map((o) => offCauseLabel(o.cause)),
            ...(guard.serviceRunning || health.open.some((o) => o.cause.startsWith('service'))
              ? []
              : ['Serviço de bloqueio parado']),
          ].join(' · ') +
            `. Com contrato ativo, mais de ${formatDurationMs(ABSENCE_THRESHOLD_MS)} assim vira dívida por ausência.`}
        </Notice>
      ) : ok ? (
        <Notice tone="success" title="Tudo certo">
          O serviço está rodando e todas as permissões estão concedidas.
        </Notice>
      ) : (
        <Notice tone="warning" title="Faltam passos">
          {`Faltam ${pending.length} de ${steps.length}. Toque em cada um pra abrir o ajuste do Android; ao voltar, o status se atualiza sozinho.`}
        </Notice>
      )}

      <Section
        title="Serviço de bloqueio"
        hint="Roda em segundo plano com uma notificação fixa e aplica o bloqueio mesmo com o app fechado."
      >
        <Card style={styles.card}>
          <View style={styles.cardHeader}>
            <AppText variant="bodyStrong" style={styles.cardTitle}>
              Estado
            </AppText>
            <AppText variant="label" color={guard.serviceRunning ? 'success' : 'danger'}>
              {guard.serviceRunning ? 'Rodando' : 'Parado'}
            </AppText>
          </View>
          <AppText
            variant="caption"
            color={hb === 'stale' && health.serviceEnabled ? 'warning' : 'textMuted'}
          >
            {describeHeartbeat(hbWall, now)}
            {hb === 'stale' && health.serviceEnabled
              ? ' Batimento atrasado: o Android pode ter matado o serviço.'
              : ''}
          </AppText>
          {guard.serviceRunning ? (
            <Button
              label="Parar serviço"
              variant="secondary"
              onPress={confirmStop}
              disabled={!guard.available}
            />
          ) : (
            <Button label="Iniciar serviço" onPress={startService} disabled={!guard.available} />
          )}
        </Card>
      </Section>

      <Section title="Passo a passo" count={pending.length || undefined}>
        {pending.length > 0 ? (
          <Button label="Configurar com o assistente" onPress={() => router.push('/permissoes')} />
        ) : null}
        {steps.map(({ kind, granted }, index) => {
          const info = permissionGuide(kind, deviceRef);
          const tip = info.tip;
          return (
            <Card
              key={kind}
              variant={granted ? 'default' : 'tonal'}
              tone={granted ? undefined : 'warning'}
              style={styles.card}
            >
              <View style={styles.cardHeader}>
                <AppText variant="bodyStrong" style={styles.cardTitle}>
                  {`${index + 1}. ${info.title}`}
                </AppText>
                <AppText variant="label" color={granted ? 'success' : 'warning'}>
                  {granted ? '✓ Feito' : 'Falta'}
                </AppText>
              </View>
              {!granted || tip ? (
                <AppText variant="caption" color="textMuted">
                  {info.why}
                </AppText>
              ) : null}
              {tip ? <AppText variant="caption">{tip}</AppText> : null}
              <Button
                label={granted ? 'Abrir ajuste' : 'Resolver'}
                variant={granted ? 'ghost' : 'secondary'}
                onPress={() => guardNative.openPermissionSettings(kind)}
                disabled={!guard.available}
              />
            </Card>
          );
        })}
      </Section>

      <Section
        title="Bloqueio desligado nos últimos 7 dias"
        count={data?.rows.length || undefined}
        hint={`Com contrato ativo, cada período desligado com mais de ${formatDurationMs(ABSENCE_THRESHOLD_MS)} de tela ligada vira uma tarefa vencida "Explicar ausência do bloqueio".`}
      >
        {!data ? (
          <AppText variant="caption" color="textMuted">
            Carregando…
          </AppText>
        ) : data.rows.length === 0 ? (
          <AppText variant="caption" color="textMuted">
            Nenhum período desligado registrado.
          </AppText>
        ) : (
          data.rows.map((row) => (
            <Card
              key={row.key}
              variant={row.tone === 'info' ? 'default' : 'tonal'}
              tone={row.tone === 'info' ? undefined : row.tone}
              style={styles.card}
            >
              <AppText variant="bodyStrong">{row.title}</AppText>
              <AppText variant="caption">{row.period}</AppText>
              <AppText variant="caption" color="textMuted">
                {row.detail}
              </AppText>
            </Card>
          ))
        )}
      </Section>

      <Section title="Mais detalhes">
        <Button
          label="Diagnóstico detalhado"
          variant="secondary"
          onPress={() => router.push('/diagnostico')}
        />
        <Button label="Atualizar" variant="ghost" onPress={refreshAll} />
      </Section>

      <AppText variant="caption" color="textMuted" style={styles.device}>
        {device.ok
          ? `Aparelho: ${device.info.manufacturer} ${device.info.model}, Android ${device.info.release} (API ${device.info.sdk})`
          : 'Aparelho: informação indisponível'}
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: Space.s2 },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Space.s2,
  },
  cardTitle: { flex: 1 },
  device: { textAlign: 'center' },
});
