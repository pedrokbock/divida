// Aba Bloqueio, em duas camadas (ADR 0011 e 0015):
// - Controle (vale sempre): "Sempre bloqueado" (na hora, sem contrato) e Categorias
//   (regra no contrato: endurecer vale na hora, afrouxar espera);
// - Dívida (só com tarefa atrasada): a lista da dívida, presa ao contrato de 21 dias.
import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import type { InstalledApp } from 'focus-guard';

import { Button } from '@/components/button';
import { Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { DisplayFont, Spacing } from '@/constants/theme';
import {
  CATEGORY_LABELS,
  defaultRules,
  shortVideoTarget,
  type AppRule,
  type Contract,
} from '@/core/rules-engine';
import { applyContractChange, previewContractChange, useContractState } from '@/features/contract';
import { AppPicker } from '@/features/contract/app-picker';
import {
  describePlannedChange,
  WHEN_LABELS,
  describeRules,
  formatDay,
  formatDayTime,
} from '@/features/contract/format';
import { hasAnyRule, sameChange } from '@/features/contract/mapping';
import { requireFeature } from '@/features/permissions';
import { missingFor } from '@/features/permissions/requirements';
import { RuleList } from '@/features/contract/rule-list';
import { useInstalledApps } from '@/features/contract/use-installed-apps';
import { categoryRulesOf, timeLimitsOf, useUsageRules } from '@/features/usage-control';
import { CategoriesSection } from '@/features/usage-control/categories-section';
import { TimeLimitsSection } from '@/features/usage-control/time-limits-section';
import { UsageSection } from '@/features/usage-control/usage-section';
import { variantFeatures } from '@/features/variant';
import { useGuardStatus } from '@/hooks/use-guard-status';
import { useTheme } from '@/hooks/use-theme';
import { now } from '@/lib/clock';

function rulesOf(c: Contract | null): AppRule[] {
  return c ? c.rules.map((r) => ({ ...r })) : defaultRules(variantFeatures.contentTargets);
}

/**
 * Sem contrato, a lista de saída só sugere os apps que estão neste celular
 * (ex.: sem Kwai instalado, o Kwai não aparece). Lista vazia de apps (leitura
 * falhou) mantém tudo, pra não sumir com a sugestão.
 */
function onlyInstalled(rules: AppRule[], installed: readonly InstalledApp[]): AppRule[] {
  if (installed.length === 0) return rules;
  const present = new Set(installed.map((a) => a.package));
  return rules.filter((r) => present.has(r.packageName));
}

/** Regra de saída pra um app recém-escolhido: só o vídeo curto quando dá, com dívida. */
function newRule(app: InstalledApp): AppRule {
  const canShort = shortVideoTarget(app.package) !== null && variantFeatures.contentTargets;
  return {
    packageName: app.package,
    label: app.label,
    scope: canShort ? 'short_video' : 'app',
    when: 'debt',
  };
}

export default function ControlScreen() {
  const theme = useTheme();
  const { active, scheduled } = useContractState();
  const guard = useGuardStatus();
  const { apps: installed, loading } = useInstalledApps();
  const usageRules = useUsageRules();
  const [rules, setRules] = useState<AppRule[]>(() => rulesOf(active));
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);

  // Quando o contrato ativo muda (assinou, endureceu, afrouxamento passou a valer),
  // a lista volta a mostrar o que vale.
  // (Ajuste durante o render: padrão do React pra estado que depende de outro valor.)
  const activeId = active?.id ?? null;
  const [shownActiveId, setShownActiveId] = useState(activeId);
  if (shownActiveId !== activeId) {
    setShownActiveId(activeId);
    setRules(rulesOf(active));
  }

  // A lista de saída (sem contrato) é podada quando os apps instalados chegam.
  const [pruned, setPruned] = useState(false);
  if (!pruned && !active && !loading) {
    setPruned(true);
    setRules((current) => onlyInstalled(current, installed));
  }

  const selection = {
    rules,
    categoryRules: categoryRulesOf(active),
    timeLimits: timeLimitsOf(active),
  };
  const changed = active ? !sameChange(selection, active) : true;
  // Voltar às regras atuais com um afrouxamento pendente = cancelar o afrouxamento
  // (conta como endurecer). Repetir o pedido já agendado só reiniciaria a espera.
  const cancelsScheduled = active !== null && !changed && scheduled !== null;
  const repeatsScheduled = scheduled !== null && sameChange(selection, scheduled);
  const canSubmit =
    !busy && !repeatsScheduled && (active ? changed || cancelsScheduled : hasAnyRule(selection));
  const buttonLabel = !active
    ? 'Assinar contrato'
    : cancelsScheduled
      ? 'Cancelar afrouxamento agendado'
      : 'Aplicar mudança';

  /**
   * Antes de pôr app novo ou trocar pra só Reels/Shorts, garante as permissões
   * do recurso. Sem elas, a lista não muda.
   */
  const changeRules = useCallback(
    async (next: AppRule[]) => {
      const before = new Map(rules.map((r) => [r.packageName, r.scope]));
      const addsShort = next.some(
        (r) => r.scope === 'short_video' && before.get(r.packageName) !== 'short_video',
      );
      const addsApp = next.some((r) => r.scope === 'app' && before.get(r.packageName) !== 'app');
      if (addsShort && !(await requireFeature('blockShortVideo'))) return;
      if (addsApp && !(await requireFeature('blockApps'))) return;
      setRules(next);
    },
    [rules],
  );

  async function submit() {
    setBusy(true);
    try {
      const preview = await previewContractChange(selection);
      if (!preview.ok) {
        Alert.alert('Não dá pra aplicar', preview.error);
        return;
      }
      const message = describePlannedChange(preview.value, now(), {
        hasActive: active !== null,
        scheduled,
      });
      const confirmed = await confirm(
        active ? 'Mudar o contrato?' : 'Assinar o contrato?',
        message,
        active ? 'Confirmar' : 'Assinar',
      );
      if (!confirmed) return;
      const result = await applyContractChange(selection);
      if (!result.ok) Alert.alert('Não dá pra aplicar', result.error);
    } catch (e) {
      console.warn('[contrato] erro ao aplicar a mudança', e);
      Alert.alert('Erro', 'Algo deu errado ao mudar o contrato. Nada foi gravado.');
    } finally {
      setBusy(false);
    }
  }

  const needsAccessibility =
    [...rules, ...usageRules].some((r) => r.scope === 'short_video') ||
    timeLimitsOf(active).some((l) => 'packageName' in l.target && l.target.scope === 'short_video');
  const hasAnyBlock =
    rules.length > 0 ||
    usageRules.length > 0 ||
    categoryRulesOf(active).length > 0 ||
    timeLimitsOf(active).length > 0;
  // Regra "sempre" antiga do contrato (antes do ADR 0011): continua editável até
  // virar "com dívida". Regra nova da dívida não mostra a escolha.
  const legacyAlways = new Set(
    (active?.rules ?? []).filter((r) => r.when === 'always').map((r) => r.packageName),
  );
  const missingForRules =
    guard.available && hasAnyBlock
      ? missingFor(
          needsAccessibility ? ['blockApps', 'blockShortVideo'] : ['blockApps'],
          guard.missing,
        )
      : [];

  return (
    <Screen tab>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>
          Bloqueio
        </Text>
        <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
          Duas camadas: o controle vale sempre; a dívida só tranca quando você deve alguma tarefa.
          Não existe &ldquo;pausar tudo&rdquo;: soltar uma regra é afrouxar, e afrouxar espera.
        </Text>
      </View>

      {missingForRules.length > 0 ? (
        <Notice
          tone="warning"
          title="Faltam permissões"
          onPress={() => router.push('/permissoes')}
          actionLabel="ver as permissões"
        >
          Sem elas o bloqueio não funciona.
        </Notice>
      ) : null}

      <Text style={[styles.layer, { color: theme.text }]}>Controle (vale sempre)</Text>
      <UsageSection installed={installed} loadingApps={loading} />
      <CategoriesSection active={active} scheduled={scheduled} />
      <TimeLimitsSection
        active={active}
        scheduled={scheduled}
        installed={installed}
        loadingApps={loading}
      />

      <Text style={[styles.layer, { color: theme.text }]}>Dívida (só com tarefa atrasada)</Text>
      <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
        Com tarefa atrasada, os vídeos curtos (Reels, Shorts, TikTok, Kwai) zeram, além do que
        estiver nesta lista. Concluir ou arquivar a tarefa devolve tudo ao controle acima.
      </Text>

      {active ? (
        <ActiveCard active={active} scheduled={scheduled} />
      ) : (
        <Notice tone="info" title="A dívida precisa de contrato">
          Sem contrato, tarefa atrasada não bloqueia nada. Assine num dia bom: depois de assinado,
          ele fica travado por 21 dias. Endurecer vale na hora (pôr app ou trocar pra app inteiro).
          Afrouxar só vale depois da trava e com espera de 24h.
        </Notice>
      )}

      <Section
        title="Lista da dívida"
        count={rules.length}
        hint="Bloqueia enquanto houver tarefa atrasada ou evento de foco. Esta lista fica presa ao contrato: afrouxar só depois da trava e com espera de 24h."
      >
        <RuleList
          rules={rules}
          installed={installed}
          onChange={(next) => void changeRules(next)}
          disabled={busy}
          showWhen={(r) => legacyAlways.has(r.packageName)}
        />
        <Button
          label="Adicionar app"
          variant="secondary"
          onPress={() => setPicking(true)}
          disabled={busy}
        />
      </Section>

      <Button
        label={buttonLabel}
        onPress={submit}
        disabled={!canSubmit}
        loading={busy}
        variant="primary"
      />

      <AppPicker
        visible={picking}
        apps={installed}
        loading={loading}
        exclude={rules.map((r) => r.packageName)}
        onClose={() => setPicking(false)}
        onPick={(app) => {
          setPicking(false);
          void changeRules([...rules, newRule(app)]);
        }}
      />
    </Screen>
  );
}

function ActiveCard({ active, scheduled }: { active: Contract; scheduled: Contract | null }) {
  return (
    <Notice tone="success" title={`Contrato valendo, travado até ${formatDay(active.lockedUntil)}`}>
      {describeRules(active) +
        (active.categoryRules?.length
          ? '\n' +
            active.categoryRules
              .map((r) => `${CATEGORY_LABELS[r.category]}: ${WHEN_LABELS[r.when]}`)
              .join('\n')
          : '') +
        (scheduled
          ? `\n\nAfrouxamento agendado para ${formatDayTime(scheduled.effectiveAt)}:\n${describeRules(scheduled)}`
          : '')}
    </Notice>
  );
}

function confirm(title: string, message: string, okLabel: string): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      title,
      message,
      [
        { text: 'Cancelar', style: 'cancel', onPress: () => resolve(false) },
        { text: okLabel, onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

const styles = StyleSheet.create({
  header: { gap: Spacing.one },
  title: { fontSize: 30, fontFamily: DisplayFont.bold, lineHeight: 36, letterSpacing: -0.5 },
  subtitle: { fontSize: 15, lineHeight: 21 },
  layer: { fontSize: 20, fontFamily: DisplayFont.bold, marginTop: Spacing.three },
});
