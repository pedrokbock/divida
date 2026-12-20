// Aba Bloqueio (antes Controle de uso), em duas listas independentes (ADR 0011):
// - "Sempre bloqueado": vale na hora, sem contrato (usage-control);
// - "Só com tarefa atrasada": a lista da dívida, presa ao contrato de 21 dias.
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import type { InstalledApp } from 'focus-guard';

import { Button } from '@/components/button';
import { Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { DisplayFont, Spacing } from '@/constants/theme';
import { defaultRules, shortVideoTarget, type AppRule, type Contract } from '@/core/rules-engine';
import { applyContractChange, previewContractChange, useContractState } from '@/features/contract';
import { AppPicker } from '@/features/contract/app-picker';
import {
  describePlannedChange,
  describeRules,
  formatDay,
  formatDayTime,
} from '@/features/contract/format';
import { hasAnyRule, sameChange } from '@/features/contract/mapping';
import { RuleList } from '@/features/contract/rule-list';
import { useInstalledApps } from '@/features/contract/use-installed-apps';
import { useUsageRules } from '@/features/usage-control';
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

  const selection = { rules };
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

  const needsAccessibility = [...rules, ...usageRules].some((r) => r.scope === 'short_video');
  // Regra "sempre" antiga do contrato (antes do ADR 0011): continua editável até
  // virar "com dívida". Regra nova da dívida não mostra a escolha.
  const legacyAlways = new Set(
    (active?.rules ?? []).filter((r) => r.when === 'always').map((r) => r.packageName),
  );
  const missingForRules = guard.available
    ? guard.missing.filter((kind) => kind !== 'accessibility' || needsAccessibility)
    : [];

  return (
    <Screen tab>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>
          Bloqueio
        </Text>
        <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
          Duas listas: o que fica bloqueado sempre e o que só tranca quando você deve alguma tarefa.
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

      <UsageSection installed={installed} loadingApps={loading} />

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
        title="Só com tarefa atrasada"
        count={rules.length}
        hint="Bloqueia enquanto houver tarefa atrasada ou evento de foco. Esta lista fica presa ao contrato: afrouxar só depois da trava e com espera de 24h."
      >
        <RuleList
          rules={rules}
          installed={installed}
          onChange={setRules}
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
          setRules((current) => [...current, newRule(app)]);
          setPicking(false);
        }}
      />
    </Screen>
  );
}

function ActiveCard({ active, scheduled }: { active: Contract; scheduled: Contract | null }) {
  return (
    <Notice tone="success" title={`Contrato valendo, travado até ${formatDay(active.lockedUntil)}`}>
      {describeRules(active) +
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
});
