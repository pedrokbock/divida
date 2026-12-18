import { router, Stack, useFocusEffect } from 'expo-router';
import type { GuardHealthInfo, PermissionKind } from 'focus-guard';
import { useCallback, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { Spacing } from '@/constants/theme';
import { ABSENCE_THRESHOLD_MS } from '@/core/rules-engine';
import { getDeviceInfoSafe } from '@/features/guard/device-info';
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
import { useTheme } from '@/hooks/use-theme';
import { now as clockNow } from '@/lib/clock';

const PERMISSION_INFO: Record<PermissionKind, { title: string; why: string }> = {
  usageAccess: {
    title: 'Acesso ao uso',
    why: 'Deixa o Dívida saber qual app está na frente, pra bloquear TikTok e Kwai quando houver tarefa atrasada.',
  },
  overlay: {
    title: 'Sobrepor a outros apps',
    why: 'Permite abrir a tela de bloqueio por cima do app bloqueado.',
  },
  batteryOptimization: {
    title: 'Bateria sem otimização',
    why: 'Impede que o Android (principalmente o Samsung) mate o serviço de bloqueio em segundo plano.',
  },
  notifications: {
    title: 'Notificações',
    why: 'Notificação fixa do serviço, aviso na hora se o bloqueio desligar e lembretes antes de vencer.',
  },
  accessibility: {
    title: 'Acessibilidade',
    why: 'Lê a tela do Instagram e do YouTube pra bloquear só Reels e Shorts, deixando feed, direct e o resto livres.',
  },
};

/** Dica extra por fabricante: o ajuste padrão de bateria não basta nesses aparelhos. */
const OEM_BATTERY_TIP: Record<string, string> = {
  samsung:
    'No Samsung, confira também Ajustes > Bateria > Limites de uso em segundo plano: o Dívida não pode estar em "Apps em suspensão" nem em "Apps em suspensão profunda".',
  xiaomi:
    'Na Xiaomi, ligue também a "Inicialização automática" do Dívida e deixe a economia de bateria do app em "Sem restrições".',
};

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
  const theme = useTheme();
  const guard = useGuardStatus();
  const [data, setData] = useState<Data | null>(null);
  const device = getDeviceInfoSafe();
  const manufacturer = device.ok ? device.info.manufacturer.toLowerCase() : '';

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
  const muted = { color: theme.textSecondary };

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
        <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
          <View style={styles.cardHeader}>
            <Text style={[styles.cardTitle, { color: theme.text }]}>Estado</Text>
            <Text
              style={[
                styles.status,
                { color: guard.serviceRunning ? theme.success : theme.danger },
              ]}
            >
              {guard.serviceRunning ? 'Rodando' : 'Parado'}
            </Text>
          </View>
          <Text
            style={[
              styles.why,
              { color: hb === 'stale' && health.serviceEnabled ? theme.warning : muted.color },
            ]}
          >
            {describeHeartbeat(hbWall, now)}
            {hb === 'stale' && health.serviceEnabled
              ? ' Batimento atrasado: o Android pode ter matado o serviço.'
              : ''}
          </Text>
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
        </View>
      </Section>

      <Section title="Passo a passo" count={pending.length || undefined}>
        {steps.map(({ kind, granted }, index) => {
          const info = PERMISSION_INFO[kind];
          const tip = kind === 'batteryOptimization' ? OEM_BATTERY_TIP[manufacturer] : undefined;
          return (
            <View
              key={kind}
              style={[
                styles.card,
                {
                  backgroundColor: theme.backgroundElement,
                  borderLeftColor: granted ? theme.success : theme.warning,
                },
              ]}
            >
              <View style={styles.cardHeader}>
                <Text style={[styles.cardTitle, { color: theme.text }]}>
                  {`${index + 1}. ${info.title}`}
                </Text>
                <Text style={[styles.status, { color: granted ? theme.success : theme.warning }]}>
                  {granted ? '✓ Feito' : 'Falta'}
                </Text>
              </View>
              {!granted || tip ? <Text style={[styles.why, muted]}>{info.why}</Text> : null}
              {tip ? <Text style={[styles.why, { color: theme.text }]}>{tip}</Text> : null}
              <Button
                label={granted ? 'Abrir ajuste' : 'Resolver'}
                variant={granted ? 'ghost' : 'secondary'}
                onPress={() => guardNative.openPermissionSettings(kind)}
                disabled={!guard.available}
              />
            </View>
          );
        })}
      </Section>

      <Section
        title="Bloqueio desligado nos últimos 7 dias"
        count={data?.rows.length || undefined}
        hint={`Com contrato ativo, cada período desligado com mais de ${formatDurationMs(ABSENCE_THRESHOLD_MS)} de tela ligada vira uma tarefa vencida "Explicar ausência do bloqueio".`}
      >
        {!data ? (
          <Text style={[styles.why, muted]}>Carregando…</Text>
        ) : data.rows.length === 0 ? (
          <Text style={[styles.why, muted]}>Nenhum período desligado registrado.</Text>
        ) : (
          data.rows.map((row) => (
            <View
              key={row.key}
              style={[
                styles.card,
                {
                  backgroundColor: theme.backgroundElement,
                  borderLeftColor: row.tone === 'info' ? theme.textSecondary : theme[row.tone],
                },
              ]}
            >
              <Text style={[styles.cardTitle, { color: theme.text }]}>{row.title}</Text>
              <Text style={[styles.why, { color: theme.text }]}>{row.period}</Text>
              <Text style={[styles.why, muted]}>{row.detail}</Text>
            </View>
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

      <Text style={[styles.device, muted]}>
        {device.ok
          ? `Aparelho: ${device.info.manufacturer} ${device.info.model}, Android ${device.info.release} (API ${device.info.sdk})`
          : 'Aparelho: informação indisponível'}
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: Spacing.three,
    borderRadius: 12,
    borderLeftWidth: 4,
    borderLeftColor: 'transparent',
    gap: Spacing.two,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.two,
  },
  cardTitle: { fontSize: 16, fontWeight: 700, flex: 1 },
  status: { fontSize: 14, fontWeight: 700 },
  why: { fontSize: 14, lineHeight: 20 },
  device: { fontSize: 12, textAlign: 'center' },
});
