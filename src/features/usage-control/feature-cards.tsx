// Bloqueio por recurso, estilo StayFree: um cartão por rede (Instagram, YouTube,
// TikTok, Kwai) que expande em interruptores. Ligar vale na hora (controle, sem
// contrato); desligar passa pela espera de 10 s. Quem decide o que existe é o
// catálogo (feature-catalog.ts), então as outras opções entram sem mexer aqui.
import { useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, Switch, View } from 'react-native';

import type { InstalledApp } from 'focus-guard';

import { AppText, Card, Icon } from '@/components/ui';
import { WaitConfirm } from '@/components/wait-confirm';
import { Radius, Space } from '@/constants/theme';
import { USAGE_LOOSEN_DELAY_MS, type UsageRule } from '@/core/rules-engine';
import { iconUri } from '@/features/contract/use-installed-apps';
import { requireFeature } from '@/features/permissions';
import { variantFeatures } from '@/features/variant';
import { useTheme } from '@/hooks/use-theme';

import type { UsageToday } from './block-state';
import {
  cardSummary,
  countOptions,
  isCoveredByWholeApp,
  isOptionOn,
  usageNote,
  visibleCards,
  visibleOptions,
  withOption,
  type FeatureOption,
  type NetworkCard,
} from './feature-catalog';
import { saveUsageRules, useUsageRules } from './index';

export function FeatureCards({
  installed,
  usage,
  hideStateLine = false,
}: {
  installed: InstalledApp[];
  usage: UsageToday;
  hideStateLine?: boolean;
}) {
  const theme = useTheme();
  const rules = useUsageRules();
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pendingOff, setPendingOff] = useState<{
    next: UsageRule[];
    message: string;
  } | null>(null);

  const contentTargets = variantFeatures.contentTargets;
  const cards = visibleCards(contentTargets);
  const { on, total } = countOptions(rules, contentTargets);

  async function save(next: UsageRule[]) {
    setBusy(true);
    try {
      const result = await saveUsageRules(next);
      if (!result.ok) Alert.alert('Não dá pra aplicar', result.error);
    } finally {
      setBusy(false);
    }
  }

  async function toggle(card: NetworkCard, option: FeatureOption, turnOn: boolean) {
    if (busy) return;
    const next = withOption(rules, card, option, turnOn);
    if (!turnOn) {
      setPendingOff({
        next,
        message: `${card.label}: ${option.label.replace('Bloquear ', '').replace('o app inteiro', 'o app')} volta a abrir normalmente, na hora.`,
      });
      return;
    }
    // Pede a permissão só ao ligar (nunca ao abrir a tela).
    const allowed = await requireFeature(
      option.needsAccessibility ? 'blockShortVideo' : 'blockApps',
    );
    if (allowed) await save(next);
  }

  return (
    <View style={styles.stack}>
      {hideStateLine ? null : (
        <AppText variant="bodyMedium">
          {on} de {total} {total === 1 ? 'recurso ativo' : 'recursos ativos'}
        </AppText>
      )}
      <AppText variant="caption" color="textMuted">
        Vale na hora e o tempo todo, sem tarefa e sem contrato. Desligar espera 10 segundos.
      </AppText>

      {cards.map((card) => {
        const expanded = open === card.id;
        const app = installed.find((a) => a.package === card.packageName);
        const uri = iconUri(app);
        const options = visibleOptions(card, contentTargets);
        return (
          <Card key={card.id} style={styles.card}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${card.label}. ${cardSummary(card, rules, contentTargets)}`}
              accessibilityState={{ expanded }}
              onPress={() => setOpen(expanded ? null : card.id)}
              style={styles.head}
            >
              {uri ? (
                <Image source={{ uri }} style={styles.icon} />
              ) : (
                <View
                  style={[styles.icon, styles.iconEmpty, { backgroundColor: theme.surfaceActive }]}
                >
                  <Icon name="video" size={22} color={theme.textMuted} />
                </View>
              )}
              <View style={styles.flex}>
                <AppText variant="titleS">{card.label}</AppText>
                <AppText variant="caption" color="textMuted">
                  {cardSummary(card, rules, contentTargets)}
                </AppText>
              </View>
              <Icon
                name={expanded ? 'chevron-down' : 'chevron-right'}
                size={20}
                color={theme.textFaint}
              />
            </Pressable>

            {expanded
              ? options.map((option) => {
                  const covered = isCoveredByWholeApp(card, option, rules);
                  const value = isOptionOn(card, option, rules);
                  return (
                    <View key={option.id} style={[styles.option, { borderTopColor: theme.border }]}>
                      <View style={styles.optionRow}>
                        <View style={styles.flex}>
                          <AppText variant="bodyMedium">{option.label}</AppText>
                          {option.description ? (
                            <AppText variant="caption" color="textMuted">
                              {option.description}
                            </AppText>
                          ) : null}
                        </View>
                        <Switch
                          value={value}
                          disabled={busy || covered}
                          onValueChange={(v) => void toggle(card, option, v)}
                          accessibilityLabel={`${card.label}: ${option.label}`}
                          trackColor={{ false: theme.borderStrong, true: theme.primarySoft }}
                          thumbColor={value ? theme.primary : theme.textMuted}
                        />
                      </View>
                      <AppText variant="caption" color={covered ? 'warning' : 'textFaint'}>
                        {covered
                          ? `O ${card.label} inteiro já está bloqueado (em "Outros apps").`
                          : usageNote(card, option, usage)}
                      </AppText>
                    </View>
                  );
                })
              : null}
          </Card>
        );
      })}

      <WaitConfirm
        visible={pendingOff !== null}
        title="Desligar mesmo?"
        message={pendingOff?.message ?? ''}
        delayMs={USAGE_LOOSEN_DELAY_MS}
        confirmLabel="Desligar"
        onCancel={() => setPendingOff(null)}
        onConfirm={() => {
          const next = pendingOff?.next;
          setPendingOff(null);
          if (next) void save(next);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: Space.s3 },
  flex: { flex: 1 },
  card: { padding: 0 },
  head: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.s3,
    padding: Space.s4,
  },
  icon: { width: 40, height: 40, borderRadius: Radius.xs },
  iconEmpty: { alignItems: 'center', justifyContent: 'center' },
  option: { gap: Space.s2, padding: Space.s4, borderTopWidth: StyleSheet.hairlineWidth },
  optionRow: { flexDirection: 'row', alignItems: 'center', gap: Space.s3 },
});
