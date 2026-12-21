// Limites de tempo por dia: cartão por limite com restante, barra, uso de hoje e um
// interruptor. Desligar é afrouxar, então o interruptor não desliga na hora: mostra a
// espera do contrato (trava de 21 dias e 24h) e agenda o desligamento.
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Image, StyleSheet, Switch, View } from 'react-native';

import type { InstalledApp } from 'focus-guard';

import { AppText, Button, Card, Chip, EmptyState, Icon } from '@/components/ui';
import { Radius, Space } from '@/constants/theme';
import {
  formatLimit,
  formatRemaining,
  sameTimeLimits,
  type CategoryApp,
  type Contract,
  type TimeLimitRule,
} from '@/core/rules-engine';
import { describePlannedChange, formatDayTime, shortVideoName } from '@/features/contract/format';
import { iconUri } from '@/features/contract/use-installed-apps';
import { useTheme } from '@/hooks/use-theme';
import { now } from '@/lib/clock';

import { limitStatuses, type LimitStatus, type UsageToday } from './block-state';
import { LimitSheet } from './limit-sheet';
import { previewTimeLimits, removeLimit, saveTimeLimits, timeLimitsOf } from './time-limits';

export interface LimitsViewProps {
  active: Contract | null;
  scheduled: Contract | null;
  installed: InstalledApp[];
  loadingApps: boolean;
  categoryApps: readonly CategoryApp[];
  usage: UsageToday;
  /** Sobe a cada toque no botão flutuante "Adicionar limite" da aba: abre a folha. */
  addRequest: number;
  /** Avisa a aba quando a folha abre ou fecha (o botão flutuante some com ela aberta). */
  onSheetOpenChange: (open: boolean) => void;
}

function confirm(title: string, message: string, okLabel: string): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      title,
      message,
      [
        { text: 'Voltar', style: 'cancel', onPress: () => resolve(false) },
        { text: okLabel, onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

/** O que o limite faz ao estourar, em uma frase curta. */
function effectOf(rule: TimeLimitRule): string {
  const parts = rule.targets.map((t) => {
    if ('category' in t) return 'categoria';
    if (t.scope === 'short_video') return `só ${shortVideoName(t.packageName) ?? 'vídeo curto'}`;
    return 'app inteiro';
  });
  return [...new Set(parts)].join(' e ');
}

export function LimitsView(props: LimitsViewProps) {
  const { active, scheduled, installed, categoryApps, usage } = props;
  const limits = useMemo(() => timeLimitsOf(active), [active]);
  const [editing, setEditing] = useState<TimeLimitRule | null>(null);
  const [sheetKey, setSheetKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const { addRequest, onSheetOpenChange } = props;

  useEffect(() => {
    onSheetOpenChange(sheetOpen);
  }, [sheetOpen, onSheetOpenChange]);

  // Toque no botão flutuante da aba (a primeira leitura, 0, não abre nada).
  const [seenRequest, setSeenRequest] = useState(addRequest);
  if (seenRequest !== addRequest) {
    setSeenRequest(addRequest);
    setEditing(null);
    setSheetKey((k) => k + 1);
    setSheetOpen(true);
  }

  const statuses = useMemo(
    () =>
      limitStatuses({
        limits,
        usage,
        apps: categoryApps,
        scheduled: scheduled
          ? { effectiveAt: scheduled.effectiveAt, timeLimits: scheduled.timeLimits }
          : null,
      }),
    [limits, usage, categoryApps, scheduled],
  );
  const iconOf = useMemo(() => new Map(installed.map((a) => [a.package, a] as const)), [installed]);

  function openAdd() {
    setEditing(null);
    setSheetKey((k) => k + 1);
    setSheetOpen(true);
  }

  function openEdit(rule: TimeLimitRule) {
    setEditing(rule);
    setSheetKey((k) => k + 1);
    setSheetOpen(true);
  }

  async function turnOff(status: LimitStatus) {
    if (busy) return;
    setBusy(true);
    try {
      const next = removeLimit(limits, status.rule);
      const preview = await previewTimeLimits(next);
      if (!preview.ok) {
        Alert.alert('Não dá pra desligar', preview.error);
        return;
      }
      const effect = describePlannedChange(preview.value, now(), { hasActive: true, scheduled });
      const ok = await confirm(
        `Desligar o limite de ${status.label}?`,
        `Desligar afrouxa o contrato, então não vale na hora. ${effect}`,
        preview.value.effectiveAt <= now() ? 'Desligar' : 'Agendar desligamento',
      );
      if (!ok) return;
      const result = await saveTimeLimits(next);
      if (!result.ok) Alert.alert('Não dá pra desligar', result.error);
    } catch (e) {
      console.warn('[limite] erro ao desligar o limite', e);
      Alert.alert('Erro', 'Algo deu errado. Nada foi gravado.');
    } finally {
      setBusy(false);
    }
  }

  /** Voltar atrás num desligamento agendado: regrava o contrato que vale (cancela o agendado). */
  async function cancelOff(status: LimitStatus) {
    if (busy) return;
    setBusy(true);
    try {
      const ok = await confirm(
        `Manter o limite de ${status.label}?`,
        'O desligamento agendado é cancelado e o limite segue valendo.',
        'Manter o limite',
      );
      if (!ok) return;
      const result = await saveTimeLimits(limits);
      if (!result.ok) Alert.alert('Não dá pra cancelar', result.error);
    } catch (e) {
      console.warn('[limite] erro ao cancelar o desligamento', e);
      Alert.alert('Erro', 'Algo deu errado. Nada foi gravado.');
    } finally {
      setBusy(false);
    }
  }

  const otherScheduled =
    scheduled !== null &&
    !sameTimeLimits(scheduled.timeLimits ?? [], limits) &&
    statuses.every((s) => s.turnsOffAt === null);

  return (
    <View style={styles.stack}>
      {limits.length === 0 ? (
        <EmptyState
          kind="blocks"
          title="Nenhum limite ainda"
          message="Ex.: Instagram e TikTok juntos, 30 minutos por dia. Estourou, o app trava até meia-noite."
        >
          <Button label="Adicionar limite" icon="plus" onPress={openAdd} />
        </EmptyState>
      ) : (
        statuses.map((s) => (
          <LimitCard
            key={s.rule.id}
            status={s}
            iconOf={iconOf}
            busy={busy}
            onEdit={() => openEdit(s.rule)}
            onToggle={() => void (s.turnsOffAt === null ? turnOff(s) : cancelOff(s))}
          />
        ))
      )}

      {otherScheduled && scheduled ? (
        <AppText variant="caption" color="warning">
          Mudança nos limites agendada para {formatDayTime(scheduled.effectiveAt)}. Até lá, vale o
          que está acima.
        </AppText>
      ) : null}

      {usage === null && limits.length > 0 ? (
        <Card variant="tonal" tone="warning">
          <AppText variant="caption">
            Sem o &ldquo;Acesso ao uso&rdquo; o Dívida não consegue medir o tempo, então o limite
            não bloqueia nem mostra o que sobrou.
          </AppText>
          <Button
            label="Ver permissões"
            variant="ghost"
            size="sm"
            onPress={() => router.push('/permissoes')}
          />
        </Card>
      ) : null}

      <LimitSheet
        key={sheetKey}
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        editing={editing}
        existing={limits}
        installed={installed}
        loadingApps={props.loadingApps}
        categoryApps={categoryApps}
        active={active}
        scheduled={scheduled}
      />
    </View>
  );
}

function LimitCard({
  status,
  iconOf,
  busy,
  onEdit,
  onToggle,
}: {
  status: LimitStatus;
  iconOf: ReadonlyMap<string, InstalledApp>;
  busy: boolean;
  onEdit: () => void;
  onToggle: () => void;
}) {
  const theme = useTheme();
  const { rule } = status;
  const measured = status.usedMs !== null;
  const barColor = status.exceeded
    ? theme.danger
    : status.fraction >= 0.8
      ? theme.warning
      : theme.primary;
  const icons = status.packages.slice(0, 3);
  const used = status.usedMs ?? 0;

  const summary = !measured
    ? 'Sem leitura do uso de hoje'
    : status.exceeded
      ? 'Limite atingido, libera amanhã'
      : formatRemaining(rule.dailyMs, used);

  return (
    <Card
      onPress={onEdit}
      accessibilityLabel={`${status.label}. ${summary}. Limite de ${formatLimit(rule.dailyMs)} por dia. Toque para mudar.`}
      style={styles.card}
    >
      <View style={styles.head}>
        <View style={styles.icons}>
          {icons.length === 0 ? (
            <View style={[styles.icon, styles.iconEmpty, { backgroundColor: theme.surfaceActive }]}>
              <Icon name="clock" size={20} color={theme.textMuted} />
            </View>
          ) : (
            icons.map((p, i) => {
              const uri = iconUri(iconOf.get(p));
              return uri ? (
                <Image
                  key={p}
                  source={{ uri }}
                  style={[styles.icon, i > 0 && styles.overlap, { borderColor: theme.surface }]}
                />
              ) : (
                <View
                  key={p}
                  style={[
                    styles.icon,
                    i > 0 && styles.overlap,
                    { backgroundColor: theme.surfaceActive, borderColor: theme.surface },
                  ]}
                />
              );
            })
          )}
        </View>
        <View style={styles.flex}>
          <AppText variant="titleS" numberOfLines={1}>
            {status.label}
          </AppText>
          <AppText variant="caption" color="textMuted" numberOfLines={1}>
            {rule.targets.length > 1 ? `${rule.targets.length} itens somados` : effectOf(rule)}
          </AppText>
        </View>
        <Switch
          value
          disabled={busy}
          onValueChange={onToggle}
          accessibilityLabel={`Limite de ${status.label}`}
          accessibilityHint={
            status.turnsOffAt === null
              ? 'Desligar espera o contrato: não vale na hora.'
              : 'Toque para manter o limite e cancelar o desligamento.'
          }
          trackColor={{ false: theme.borderStrong, true: theme.primarySoft }}
          thumbColor={theme.primary}
        />
      </View>

      <View style={styles.numbers}>
        <AppText variant="titleM" color={status.exceeded ? 'danger' : 'text'}>
          {summary}
        </AppText>
        <AppText variant="caption" color="textMuted">
          {measured
            ? `${formatLimit(used)} de ${formatLimit(rule.dailyMs)}`
            : formatLimit(rule.dailyMs)}
        </AppText>
      </View>

      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel="Uso de hoje"
        accessibilityValue={{ min: 0, max: 100, now: Math.round(status.fraction * 100) }}
        style={[styles.track, { backgroundColor: theme.surfaceSunken }]}
      >
        <View
          style={[
            styles.fill,
            { backgroundColor: barColor, width: `${Math.round(status.fraction * 100)}%` },
          ]}
        />
      </View>

      <View style={styles.chips}>
        {status.turnsOffAt !== null ? (
          <Chip
            icon="clock"
            label={`Desliga em ${formatDayTime(status.turnsOffAt)}`}
            tint={theme.warning}
          />
        ) : null}
        {rule.targets.some((t) => 'packageName' in t && t.scope === 'short_video') ? (
          <Chip label="Android mede o app inteiro" />
        ) : null}
        {rule.targets.some((t) => 'category' in t) ? <Chip label="Isentos ficam de fora" /> : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  stack: { gap: Space.s3 },
  flex: { flex: 1 },
  card: { gap: Space.s3 },
  head: { flexDirection: 'row', alignItems: 'center', gap: Space.s3 },
  icons: { flexDirection: 'row' },
  icon: { width: 36, height: 36, borderRadius: Radius.xs, borderWidth: 2 },
  iconEmpty: { alignItems: 'center', justifyContent: 'center' },
  overlap: { marginLeft: -12 },
  numbers: { gap: 2 },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.s2 },
});
