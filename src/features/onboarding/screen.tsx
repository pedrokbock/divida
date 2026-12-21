// Onboarding de primeiro uso: 2 a 4 passos curtos. Explica a regra (dívida tranca
// vídeo curto) e o contrato de 21 dias, e pede cada permissão com o motivo, na hora
// certa, reaproveitando requireFeature. Nada de "usar seus dados": nada sai do celular.
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Screen } from '@/components/screen';
import { AppText, Button, Icon, type IconName } from '@/components/ui';
import { Radius, Space } from '@/constants/theme';
import { setSetting } from '@/data/settings-repo';
import { requireFeature } from '@/features/permissions';
import { useGuardStatus } from '@/hooks/use-guard-status';
import { useTheme } from '@/hooks/use-theme';

import {
  filledSegments,
  nextStepIndex,
  onboardingSteps,
  ONBOARDING_KEY,
  type OnboardingStepId,
} from './logic';

const STEP_ICON: Record<OnboardingStepId, IconName> = {
  debt: 'video',
  contract: 'lock',
  blocking: 'shield-check',
  reminders: 'bell',
};

/** Marca o onboarding como concluído (também vale para "Pular") e vai pro Hoje. */
async function finish() {
  await setSetting(ONBOARDING_KEY, '1');
  router.replace('/');
}

export function OnboardingScreen() {
  const theme = useTheme();
  const guard = useGuardStatus();
  // Os passos são decididos uma vez: conceder uma permissão no meio não pode
  // encolher a lista e pular um passo.
  const steps = useMemo(
    () => onboardingSteps(guard.available, guard.missing),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const step = steps[index];
  const filled = filledSegments(index, steps.length);
  const isLast = nextStepIndex(index, steps.length) === null;

  function advance() {
    const next = nextStepIndex(index, steps.length);
    if (next === null) void finish();
    else setIndex(next);
  }

  async function ask() {
    if (!step.feature) return advance();
    setBusy(true);
    try {
      await requireFeature(step.feature);
    } finally {
      setBusy(false);
    }
    // Concedeu ou deixou pra depois: o passo cumpriu o papel e a sequência segue.
    advance();
  }

  return (
    <Screen
      footer={
        <View style={styles.footer}>
          {step.feature ? (
            <>
              <Button
                label={step.askLabel ?? 'Ativar'}
                onPress={() => void ask()}
                loading={busy}
                fullWidth
              />
              <Button
                label={isLast ? 'Agora não e concluir' : 'Agora não'}
                variant="ghost"
                onPress={advance}
                disabled={busy}
                fullWidth
              />
            </>
          ) : (
            <Button label={isLast ? 'Começar' : 'Continuar'} onPress={advance} fullWidth />
          )}
        </View>
      }
    >
      <View style={styles.topRow}>
        <View
          style={styles.bar}
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={`Passo ${index + 1} de ${steps.length}`}
          accessibilityValue={{ min: 0, max: steps.length, now: index + 1 }}
        >
          {steps.map((s, i) => (
            <View
              key={s.id}
              style={[
                styles.segment,
                { backgroundColor: i < filled ? theme.primary : theme.surfaceActive },
              ]}
            />
          ))}
        </View>
        <Button label="Pular" variant="ghost" size="sm" onPress={() => void finish()} />
      </View>

      <View style={styles.body}>
        <View style={[styles.badge, { backgroundColor: theme.primarySoft }]}>
          <Icon name={STEP_ICON[step.id]} size={36} color={theme.primaryInk} />
        </View>
        <AppText variant="titleL" accessibilityRole="header">
          {step.title}
        </AppText>
        <AppText variant="body" color="textMuted">
          {step.message}
        </AppText>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', alignItems: 'center', gap: Space.s3 },
  bar: { flex: 1, flexDirection: 'row', gap: Space.s1 },
  segment: { flex: 1, height: 4, borderRadius: Radius.full },
  body: { gap: Space.s4, paddingTop: Space.s8 },
  badge: {
    width: 72,
    height: 72,
    borderRadius: Radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: { gap: Space.s2 },
});
