// Peças visuais da tela Ajustes ligadas às notificações. Ficam aqui (e não em
// src/components) porque são desta frente.
import {
  Children,
  Fragment,
  isValidElement,
  useCallback,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { AppState, Linking, Pressable, StyleSheet, Switch, View } from 'react-native';

import { AppText, Card, ListRow } from '@/components/ui';
import { Radius, Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { stepHour, stepMinute } from './schedule';
import {
  ensurePermission,
  getNotificationPermission,
  loadNotificationSettings,
  updateNotificationSettings,
  type PermissionState,
} from './service';
import type { NotificationSettings } from './settings';

/** Passo do minuto no seletor. */
const MINUTE_STEP = 5;

/** Preferências com gravação otimista: a tela muda na hora e o agendamento vem atrás. */
export function useNotificationSettings() {
  const [settings, setSettings] = useState<NotificationSettings | null>(null);

  useEffect(() => {
    let alive = true;
    loadNotificationSettings()
      .then((s) => alive && setSettings(s))
      .catch((e) => console.warn('[notificacoes] falha ao ler preferências', e));
    return () => {
      alive = false;
    };
  }, []);

  const update = useCallback((patch: Partial<NotificationSettings>) => {
    setSettings((prev) => (prev ? { ...prev, ...patch } : prev));
    updateNotificationSettings(patch).catch((e) =>
      console.warn('[notificacoes] falha ao gravar preferências', e),
    );
  }, []);

  return { settings, update };
}

export function usePermission() {
  const [state, setState] = useState<PermissionState | null>(null);

  useEffect(() => {
    const refresh = () => {
      getNotificationPermission()
        .then(setState)
        .catch(() => setState(null));
    };
    refresh();
    // Volta das configurações do Android: confere de novo.
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') refresh();
    });
    return () => sub.remove();
  }, []);

  const request = useCallback(async () => {
    const before = state;
    const next = await ensurePermission();
    setState(next);
    // Já estava negada e continua: o Android não pergunta mais, só nas configurações.
    if (before === 'denied' && next !== 'granted') await Linking.openSettings();
  }, [state]);

  return { state, request };
}

/** Achata fragmentos pra cada linha ganhar sua divisória. */
function flatten(children: ReactNode): ReactNode[] {
  return Children.toArray(children).flatMap((c) =>
    isValidElement<{ children?: ReactNode }>(c) && c.type === Fragment
      ? flatten(c.props.children)
      : [c],
  );
}

/** Seção da tela: título pequeno e um cartão com as linhas separadas por divisória. */
export function Section({ title, children }: { title: string; children: ReactNode }) {
  const theme = useTheme();
  const items = flatten(children);
  return (
    <View style={styles.section}>
      <AppText variant="label" color="textMuted" accessibilityRole="header">
        {title}
      </AppText>
      <Card style={styles.card}>
        {items.map((child, i) => (
          <View key={i}>
            {i > 0 ? <View style={[styles.divider, { backgroundColor: theme.border }]} /> : null}
            {child}
          </View>
        ))}
      </Card>
    </View>
  );
}

export function SwitchRow({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  const theme = useTheme();
  return (
    <ListRow
      title={label}
      subtitle={hint}
      trailing={
        <Switch
          value={value}
          onValueChange={onChange}
          accessibilityLabel={label}
          trackColor={{ false: theme.surfaceActive, true: theme.primary }}
          thumbColor={value ? theme.onPrimary : theme.textMuted}
        />
      }
    />
  );
}

export function ButtonRow({
  label,
  hint,
  onPress,
}: {
  label: string;
  hint?: string;
  onPress: () => void;
}) {
  return <ListRow title={label} subtitle={hint} chevron onPress={onPress} />;
}

/** Seletor simples de hora e minuto: botões de menos e mais, sem dependência nova. */
export function TimeStepper({
  hour,
  minute,
  disabled,
  onChange,
}: {
  hour: number;
  minute: number;
  disabled?: boolean;
  onChange: (hour: number, minute: number) => void;
}) {
  return (
    <View style={[styles.stepRow, disabled && styles.disabled]}>
      <AppText variant="bodyMedium">Horário</AppText>
      <View style={styles.stepper}>
        <StepButton
          label="−"
          a11y="Uma hora a menos"
          onPress={() => onChange(stepHour(hour, -1), minute)}
          disabled={disabled}
        />
        <AppText variant="titleM" style={styles.time}>
          {String(hour).padStart(2, '0')}
        </AppText>
        <StepButton
          label="+"
          a11y="Uma hora a mais"
          onPress={() => onChange(stepHour(hour, 1), minute)}
          disabled={disabled}
        />
        <AppText variant="titleM" style={styles.colon}>
          :
        </AppText>
        <StepButton
          label="−"
          a11y={`${MINUTE_STEP} minutos a menos`}
          onPress={() => onChange(hour, stepMinute(minute, -1, MINUTE_STEP))}
          disabled={disabled}
        />
        <AppText variant="titleM" style={styles.time}>
          {String(minute).padStart(2, '0')}
        </AppText>
        <StepButton
          label="+"
          a11y={`${MINUTE_STEP} minutos a mais`}
          onPress={() => onChange(hour, stepMinute(minute, 1, MINUTE_STEP))}
          disabled={disabled}
        />
      </View>
    </View>
  );
}

function StepButton({
  label,
  a11y,
  onPress,
  disabled,
}: {
  label: string;
  a11y: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [
        styles.stepButton,
        { backgroundColor: theme.surfaceActive },
        pressed && styles.pressed,
      ]}
    >
      <AppText variant="bodyStrong">{label}</AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { gap: Space.s2 },
  card: { padding: 0 },
  divider: { height: StyleSheet.hairlineWidth, marginHorizontal: Space.s4 },
  stepRow: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Space.s3,
    paddingHorizontal: Space.s4,
    paddingVertical: Space.s2,
  },
  pressed: { opacity: 0.6 },
  disabled: { opacity: 0.4 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: Space.s1 },
  time: { minWidth: 32, textAlign: 'center' },
  colon: { textAlign: 'center' },
  stepButton: {
    width: 48,
    height: 48,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
