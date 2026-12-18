// Lista de alvos com um interruptor por alvo (TikTok, Kwai, Reels, Shorts).
import { Pressable, StyleSheet, Switch } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import {
  ALL_APP_TARGETS,
  ALL_CONTENT_TARGETS,
  type AppTarget,
  type ContentTarget,
  type ContractChange,
} from '@/core/rules-engine';

import { variantFeatures } from '@/features/variant';

import { TARGET_LABELS } from './format';
import { normalizeChange } from './mapping';

type Target = AppTarget | ContentTarget;

function isApp(t: Target): t is AppTarget {
  return (ALL_APP_TARGETS as readonly string[]).includes(t);
}

function toggle(selection: ContractChange, t: Target): ContractChange {
  if (isApp(t)) {
    const apps = selection.apps.includes(t)
      ? selection.apps.filter((a) => a !== t)
      : [...selection.apps, t];
    return normalizeChange({ ...selection, apps });
  }
  const content = selection.content.includes(t)
    ? selection.content.filter((c) => c !== t)
    : [...selection.content, t];
  return normalizeChange({ ...selection, content });
}

export function TargetList({
  selection,
  onChange,
  disabled,
}: {
  selection: ContractChange;
  onChange: (next: ContractChange) => void;
  disabled?: boolean;
}) {
  // Reels e Shorts dependem do Accessibility, que a variante loja não tem.
  const targets: Target[] = variantFeatures.contentTargets
    ? [...ALL_APP_TARGETS, ...ALL_CONTENT_TARGETS]
    : [...ALL_APP_TARGETS];
  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      {targets.map((t) => {
        const on = isApp(t) ? selection.apps.includes(t) : selection.content.includes(t);
        return (
          <Pressable
            key={t}
            style={styles.row}
            disabled={disabled}
            onPress={() => onChange(toggle(selection, t))}
            accessibilityRole="switch"
            accessibilityState={{ checked: on, disabled }}
          >
            <ThemedText style={styles.label}>{TARGET_LABELS[t]}</ThemedText>
            <Switch
              value={on}
              disabled={disabled}
              onValueChange={() => onChange(toggle(selection, t))}
            />
          </Pressable>
        );
      })}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Spacing.three, paddingHorizontal: Spacing.three },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.two,
    minHeight: 48,
  },
  label: { flex: 1 },
});
