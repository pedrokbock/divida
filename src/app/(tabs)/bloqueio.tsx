// Aba Bloqueio, curta e em três visões (ADR 0011, 0015, 0017 e 0019):
// - Limites: tempo por dia, com restante e barra (o que mais se olha);
// - Recursos: Reels, Shorts, TikTok e Kwai em cartões por rede, mais categorias;
// - Dívida: a lista que só tranca com tarefa atrasada, presa ao contrato.
// No topo, um cartão de estado: quantas regras, a dívida de agora e o que está travado.
// Um modo só de salvar: cada mudança mostra o efeito, confirma e vale. Sem botão final
// nem rascunho solto (o único rascunho, antes do contrato, não se perde ao trocar de aba).
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GuardBanner } from '@/components/guard-banner';
import { AppText, Button, Card, FilterChip, Fab, useHideOnScroll } from '@/components/ui';
import { BottomTabInset, MaxContentWidth, Space } from '@/constants/theme';
import { rowsToCategoryApps } from '@/features/usage-control/categories-mapping';
import { ALL_APP_CATEGORIES } from '@/core/rules-engine';
import { useContractState } from '@/features/contract';
import { useInstalledApps } from '@/features/contract/use-installed-apps';
import { guardBanner } from '@/features/guard/permission-prompt';
import { missingFor } from '@/features/permissions/requirements';
import { useDebt } from '@/features/tasks';
import {
  categoryRulesOf,
  useCategoryRows,
  timeLimitsOf,
  useUsageRules,
} from '@/features/usage-control';
import { blockState, limitStatuses } from '@/features/usage-control/block-state';
import { CategoriesSection } from '@/features/usage-control/categories-section';
import { DebtView } from '@/features/usage-control/debt-view';
import { FeatureCards } from '@/features/usage-control/feature-cards';
import { LimitsView } from '@/features/usage-control/limits-view';
import { getBlockView, setBlockView, type BlockView } from '@/features/usage-control/view-memory';
import { StateCard } from '@/features/usage-control/state-card';
import { useTodayUsage } from '@/features/usage-control/use-today-usage';
import { UsageSection } from '@/features/usage-control/usage-section';
import { NETWORK_CARDS, countOptions } from '@/features/usage-control/feature-catalog';
import { variantFeatures } from '@/features/variant';
import { useGuardStatus } from '@/hooks/use-guard-status';
import { useTheme } from '@/hooks/use-theme';

const VIEWS: { id: BlockView; label: string }[] = [
  { id: 'limits', label: 'Limites' },
  { id: 'features', label: 'Recursos' },
  { id: 'debt', label: 'Dívida' },
];

export default function BloqueioScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const fab = useHideOnScroll();
  const guard = useGuardStatus();
  const { active, scheduled } = useContractState();
  const { apps: installed, loading } = useInstalledApps();
  const usageRules = useUsageRules();
  const usage = useTodayUsage();
  const debt = useDebt();
  const categoryRows = useCategoryRows();
  const [view, setViewState] = useState<BlockView>(getBlockView);
  const [addRequest, setAddRequest] = useState(0);
  const [sheetOpen, setSheetOpen] = useState(false);

  function setView(next: BlockView) {
    setBlockView(next);
    setViewState(next);
  }

  const categoryApps = useMemo(() => rowsToCategoryApps(categoryRows), [categoryRows]);
  const limits = useMemo(() => timeLimitsOf(active), [active]);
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

  const state = useMemo(
    () =>
      blockState({
        usageRules,
        contractRules: active?.rules ?? [],
        categoryRules: categoryRulesOf(active),
        limits: statuses,
        features: countOptions(usageRules, variantFeatures.contentTargets),
        overdueCount: debt.overdue.length,
        categoryTotal: ALL_APP_CATEGORIES.length,
      }),
    [usageRules, active, statuses, debt.overdue.length],
  );

  // Permissões que faltam pra o que já está ligado (só avisa; pedir é ao ligar).
  const needsShort =
    usageRules.some((r) => r.scope === 'short_video') ||
    limits.some((l) => l.targets.some((t) => 'packageName' in t && t.scope === 'short_video'));
  const hasAnyBlock = state.active;
  const missingForRules =
    guard.available && hasAnyBlock
      ? missingFor(needsShort ? ['blockApps', 'blockShortVideo'] : ['blockApps'], guard.missing)
      : [];

  const banner = guardBanner(guard);
  const topInset = insets.top;

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: theme.bg }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {banner ? (
        <View style={[styles.bannerWrap, { paddingTop: topInset + Space.s2 }]}>
          <View style={styles.inner}>
            <GuardBanner banner={banner} />
          </View>
        </View>
      ) : null}
      <ScrollView
        style={styles.flex}
        keyboardShouldPersistTaps="handled"
        onScroll={fab.onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: (banner ? 0 : topInset) + Space.s4,
            paddingBottom: BottomTabInset + Space.s16,
          },
        ]}
      >
        <View style={styles.inner}>
          <AppText variant="titleL" accessibilityRole="header">
            Bloqueio
          </AppText>

          <StateCard state={state} hasDebt={debt.hasDebt} />

          {missingForRules.length > 0 ? (
            <Card variant="tonal" tone="warning">
              <AppText variant="bodyStrong">Faltam permissões</AppText>
              <AppText variant="caption">Sem elas o bloqueio não funciona direito.</AppText>
              <Button
                label="Ver as permissões"
                variant="ghost"
                size="sm"
                onPress={() => router.push('/permissoes')}
              />
            </Card>
          ) : null}

          <View style={styles.tabs} accessibilityRole="tablist">
            {VIEWS.map((v) => (
              <FilterChip
                key={v.id}
                label={v.label}
                selected={view === v.id}
                onPress={() => setView(v.id)}
              />
            ))}
          </View>

          {view === 'limits' ? (
            <LimitsView
              active={active}
              scheduled={scheduled}
              installed={installed}
              loadingApps={loading}
              categoryApps={categoryApps}
              usage={usage}
              addRequest={addRequest}
              onSheetOpenChange={setSheetOpen}
            />
          ) : null}

          {view === 'features' ? (
            <View style={styles.stack}>
              <FeatureCards installed={installed} usage={usage} />
              <UsageSection
                installed={installed}
                loadingApps={loading}
                title="Outros apps sempre bloqueados"
                hide={NETWORK_CARDS.map((c) => c.packageName)}
              />
              <CategoriesSection active={active} scheduled={scheduled} />
            </View>
          ) : null}

          {view === 'debt' ? (
            <DebtView
              active={active}
              scheduled={scheduled}
              installed={installed}
              loadingApps={loading}
            />
          ) : null}
        </View>
      </ScrollView>

      {view === 'limits' ? (
        <Fab
          label="Adicionar limite"
          extended
          visible={fab.visible && !sheetOpen}
          onPress={() => setAddRequest((n) => n + 1)}
        />
      ) : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bannerWrap: { paddingHorizontal: Space.s4, alignItems: 'center' },
  content: { paddingHorizontal: Space.s4, alignItems: 'center' },
  inner: { width: '100%', maxWidth: MaxContentWidth, gap: Space.s4 },
  stack: { gap: Space.s6 },
  tabs: { flexDirection: 'row', gap: Space.s2 },
});
