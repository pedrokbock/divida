// Aba Bloqueio, curta e em três visões (ADR 0011, 0015, 0017 e 0019):
// - Limites: tempo por dia, com restante e barra (o que mais se olha);
// - Recursos: Reels, Shorts, TikTok e Kwai em cartões por rede, mais categorias;
// - Dívida: a lista que só tranca com tarefa atrasada, presa ao contrato.
// No topo, um cartão de estado: quantas regras, a dívida de agora e o que está travado.
// Um modo só de salvar: cada mudança mostra o efeito, confirma e vale. Sem botão final
// nem rascunho solto (o único rascunho, antes do contrato, não se perde ao trocar de aba).
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Screen } from '@/components/screen';
import { AppText, Button, Card, FilterChip } from '@/components/ui';
import { Space } from '@/constants/theme';
import { rowsToCategoryApps } from '@/features/usage-control/categories-mapping';
import { ALL_APP_CATEGORIES } from '@/core/rules-engine';
import { useContractState } from '@/features/contract';
import { useInstalledApps } from '@/features/contract/use-installed-apps';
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

const VIEWS: { id: BlockView; label: string }[] = [
  { id: 'limits', label: 'Limites' },
  { id: 'features', label: 'Recursos' },
  { id: 'debt', label: 'Dívida' },
];

export default function BloqueioScreen() {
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

  return (
    <Screen
      tab
      fab={
        view === 'limits'
          ? {
              label: 'Adicionar limite',
              extended: true,
              hidden: sheetOpen,
              onPress: () => setAddRequest((n) => n + 1),
            }
          : false
      }
    >
      <>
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
      </>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: Space.s6 },
  tabs: { flexDirection: 'row', gap: Space.s2 },
});
