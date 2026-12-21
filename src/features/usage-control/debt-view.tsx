// Dívida: a lista que só tranca com tarefa atrasada. Presa ao contrato de 21 dias.
// Um modo só de salvar: cada mudança mostra o efeito e pede confirmação. Antes do
// contrato existir há um rascunho (que não se perde ao trocar de aba) e o botão de assinar.
import { useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';

import type { InstalledApp } from 'focus-guard';

import { AppText, Button, Card, Sheet } from '@/components/ui';
import { Space } from '@/constants/theme';
import {
  CATEGORY_LABELS,
  shortVideoTarget,
  type AppRule,
  type Contract,
} from '@/core/rules-engine';
import { applyContractChange, previewContractChange } from '@/features/contract';
import { AppPicker } from '@/features/contract/app-picker';
import {
  WHEN_LABELS,
  describePlannedChange,
  describeRules,
  formatDay,
  formatDayTime,
} from '@/features/contract/format';
import { RuleList } from '@/features/contract/rule-list';
import { requireFeature } from '@/features/permissions';
import { variantFeatures } from '@/features/variant';
import { now } from '@/lib/clock';

import { ContractStepBody } from './contract-step';
import { signingRules } from './contract-defaults';
import { setDebtDraft, useDebtDraft } from './debt-draft';
import { categoryRulesOf } from './categories';
import { timeLimitsOf } from './time-limits';

function newRule(app: InstalledApp): AppRule {
  const canShort = shortVideoTarget(app.package) !== null && variantFeatures.contentTargets;
  return {
    packageName: app.package,
    label: app.label,
    scope: canShort ? 'short_video' : 'app',
    when: 'debt',
  };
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

export function DebtView({
  active,
  scheduled,
  installed,
  loadingApps,
}: {
  active: Contract | null;
  scheduled: Contract | null;
  installed: InstalledApp[];
  loadingApps: boolean;
}) {
  const { height } = useWindowDimensions();
  const draft = useDebtDraft();
  const fallback = useMemo(
    () =>
      signingRules(
        variantFeatures.contentTargets,
        installed.map((a) => a.package),
      ),
    [installed],
  );
  const [picking, setPicking] = useState(false);
  const [signing, setSigning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const rules: AppRule[] = active ? active.rules.map((r) => ({ ...r })) : (draft ?? fallback);
  // Regra "sempre" antiga do contrato continua editável até virar "com dívida".
  const legacyAlways = new Set(
    (active?.rules ?? []).filter((r) => r.when === 'always').map((r) => r.packageName),
  );

  /** Permissões do que entra: só ao pôr app novo ou apertar o escopo. */
  async function allowed(next: AppRule[]): Promise<boolean> {
    const before = new Map(rules.map((r) => [r.packageName, r.scope]));
    const addsShort = next.some(
      (r) => r.scope === 'short_video' && before.get(r.packageName) !== 'short_video',
    );
    const addsApp = next.some((r) => r.scope === 'app' && before.get(r.packageName) !== 'app');
    if (addsShort && !(await requireFeature('blockShortVideo'))) return false;
    if (addsApp && !(await requireFeature('blockApps'))) return false;
    return true;
  }

  async function change(next: AppRule[]) {
    if (!active) {
      // Antes de assinar só se monta o rascunho (nada vale ainda).
      if (await allowed(next)) setDebtDraft(next);
      return;
    }
    if (busy) return;
    setBusy(true);
    try {
      if (!(await allowed(next))) return;
      const selection = {
        rules: next,
        categoryRules: categoryRulesOf(active),
        timeLimits: timeLimitsOf(active),
      };
      const preview = await previewContractChange(selection);
      if (!preview.ok) {
        Alert.alert('Não dá pra aplicar', preview.error);
        return;
      }
      const effect = describePlannedChange(preview.value, now(), { hasActive: true, scheduled });
      if (!(await confirm('Mudar a lista da dívida?', effect, 'Confirmar'))) return;
      const result = await applyContractChange(selection);
      if (!result.ok) Alert.alert('Não dá pra aplicar', result.error);
    } catch (e) {
      console.warn('[contrato] erro ao aplicar a mudança', e);
      Alert.alert('Erro', 'Algo deu errado. Nada foi gravado.');
    } finally {
      setBusy(false);
    }
  }

  async function sign() {
    setBusy(true);
    setError(null);
    try {
      const result = await applyContractChange({ rules });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setDebtDraft(null);
      setSigning(false);
    } catch (e) {
      console.warn('[contrato] erro ao assinar', e);
      setError('Algo deu errado. Nada foi gravado.');
    } finally {
      setBusy(false);
    }
  }

  /** Cancela o afrouxamento agendado: regrava o que vale hoje (vale na hora). */
  async function cancelScheduled() {
    if (!active || busy) return;
    setBusy(true);
    try {
      const result = await applyContractChange({
        rules: active.rules,
        categoryRules: categoryRulesOf(active),
        timeLimits: timeLimitsOf(active),
      });
      if (!result.ok) Alert.alert('Não dá pra cancelar', result.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.stack}>
      <AppText variant="caption" color="textMuted">
        Com tarefa atrasada, os vídeos curtos (Reels, Shorts, TikTok, Kwai) trancam, além do que
        estiver nesta lista. Concluir ou arquivar a tarefa devolve tudo ao controle.
      </AppText>

      {active ? (
        <Card variant="tonal" tone="success">
          <AppText variant="bodyStrong">
            Contrato valendo, travado até {formatDay(active.lockedUntil)}
          </AppText>
          <AppText variant="caption" color="textMuted">
            {describeRules(active)}
            {active.categoryRules?.length
              ? '\n' +
                active.categoryRules
                  .map((r) => `${CATEGORY_LABELS[r.category]}: ${WHEN_LABELS[r.when]}`)
                  .join('\n')
              : ''}
          </AppText>
          {scheduled ? (
            <>
              <AppText variant="caption" color="warning">
                Afrouxamento agendado para {formatDayTime(scheduled.effectiveAt)}.
              </AppText>
              <Button
                label="Cancelar o agendamento"
                variant="ghost"
                size="sm"
                disabled={busy}
                onPress={() => void cancelScheduled()}
              />
            </>
          ) : null}
        </Card>
      ) : (
        <Card variant="tonal" tone="warning">
          <AppText variant="bodyStrong">A dívida precisa de contrato</AppText>
          <AppText variant="caption">
            Sem contrato, tarefa atrasada não bloqueia nada. Depois de assinado ele fica travado por
            21 dias: endurecer vale na hora, afrouxar espera.
          </AppText>
        </Card>
      )}

      <RuleList
        rules={rules}
        installed={installed}
        onChange={(next) => void change(next)}
        disabled={busy}
        showWhen={(r) => legacyAlways.has(r.packageName)}
      />
      <View style={styles.row}>
        <Button
          label="Adicionar app"
          variant="secondary"
          icon="plus"
          onPress={() => setPicking(true)}
          disabled={busy}
        />
        {!active ? (
          <Button
            label="Assinar contrato"
            disabled={rules.length === 0}
            onPress={() => {
              setError(null);
              setSigning(true);
            }}
          />
        ) : null}
      </View>

      <AppPicker
        visible={picking}
        apps={installed}
        loading={loadingApps}
        exclude={rules.map((r) => r.packageName)}
        onClose={() => setPicking(false)}
        onPick={(app) => {
          setPicking(false);
          void change([...rules, newRule(app)]);
        }}
      />

      <Sheet
        visible={signing}
        onClose={() => (busy ? undefined : setSigning(false))}
        title="Isso vira contrato de 21 dias"
      >
        <ScrollView style={{ maxHeight: height * 0.72 }}>
          <ContractStepBody
            debtRules={rules}
            busy={busy}
            error={error}
            onConfirm={() => void sign()}
            onBack={() => setSigning(false)}
          />
        </ScrollView>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: Space.s3 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: Space.s2 },
});
