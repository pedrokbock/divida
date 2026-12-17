// Peças visuais da tela Ajustes ligadas às notificações. Ficam aqui (e não em
// src/components) porque são desta frente.
import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, Pressable, StyleSheet, Switch, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';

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

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <ThemedText type="smallBold" themeColor="textSecondary">
        {title}
      </ThemedText>
      <ThemedView type="backgroundElement" style={styles.card}>
        {children}
      </ThemedView>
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
  return (
    <View style={styles.row}>
      <View style={styles.rowText}>
        <ThemedText>{label}</ThemedText>
        {hint ? (
          <ThemedText type="small" themeColor="textSecondary">
            {hint}
          </ThemedText>
        ) : null}
      </View>
      <Switch value={value} onValueChange={onChange} accessibilityLabel={label} />
    </View>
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
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={styles.rowText}>
        <ThemedText>{label}</ThemedText>
        {hint ? (
          <ThemedText type="small" themeColor="textSecondary">
            {hint}
          </ThemedText>
        ) : null}
      </View>
      <ThemedText themeColor="textSecondary">›</ThemedText>
    </Pressable>
  );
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
    <View style={[styles.row, disabled && styles.disabled]}>
      <ThemedText>Horário</ThemedText>
      <View style={styles.stepper}>
        <StepButton
          label="−"
          a11y="Uma hora a menos"
          onPress={() => onChange(stepHour(hour, -1), minute)}
          disabled={disabled}
        />
        <ThemedText type="subtitle" style={styles.time}>
          {String(hour).padStart(2, '0')}
        </ThemedText>
        <StepButton
          label="+"
          a11y="Uma hora a mais"
          onPress={() => onChange(stepHour(hour, 1), minute)}
          disabled={disabled}
        />
        <ThemedText type="subtitle" style={styles.colon}>
          :
        </ThemedText>
        <StepButton
          label="−"
          a11y={`${MINUTE_STEP} minutos a menos`}
          onPress={() => onChange(hour, stepMinute(minute, -1, MINUTE_STEP))}
          disabled={disabled}
        />
        <ThemedText type="subtitle" style={styles.time}>
          {String(minute).padStart(2, '0')}
        </ThemedText>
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
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      hitSlop={6}
      style={({ pressed }) => [styles.stepButton, pressed && styles.pressed]}
    >
      <ThemedView type="backgroundSelected" style={styles.stepButtonInner}>
        <ThemedText type="smallBold">{label}</ThemedText>
      </ThemedView>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { gap: Spacing.two },
  card: { borderRadius: 16, paddingHorizontal: Spacing.three, paddingVertical: Spacing.one },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.three,
    paddingVertical: Spacing.three,
  },
  rowText: { flex: 1, gap: Spacing.half },
  pressed: { opacity: 0.6 },
  disabled: { opacity: 0.4 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  time: { fontSize: 24, lineHeight: 32, minWidth: 36, textAlign: 'center' },
  colon: { fontSize: 24, lineHeight: 32 },
  stepButton: { borderRadius: 999 },
  stepButtonInner: {
    width: 32,
    height: 32,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
