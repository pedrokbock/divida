// Seção "Sempre bloqueado" da tela Controle de uso (ADR 0011). Muda na hora,
// sem contrato. Pôr app ou trocar pra app inteiro grava direto; tirar ou trocar
// pra só vídeo curto passa por 10 s de espera.
import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import type { InstalledApp } from 'focus-guard';

import { Button } from '@/components/button';
import { Section } from '@/components/section';
import { WaitConfirm } from '@/components/wait-confirm';
import { Spacing } from '@/constants/theme';
import {
  USAGE_LOOSEN_DELAY_MS,
  loosensUsageRules,
  shortVideoTarget,
  type AppRule,
  type UsageRule,
} from '@/core/rules-engine';
import { AppPicker } from '@/features/contract/app-picker';
import { RuleList } from '@/features/contract/rule-list';
import { variantFeatures } from '@/features/variant';
import { useTheme } from '@/hooks/use-theme';

import { saveUsageRules, useUsageRules } from './index';

function toAppRules(rules: readonly UsageRule[]): AppRule[] {
  return rules.map((r) => ({ ...r, when: 'always' }));
}

function toUsageRules(rules: readonly AppRule[]): UsageRule[] {
  return rules.map(({ packageName, label, scope }) => ({ packageName, label, scope }));
}

/** Regra de saída pra um app recém-escolhido: só o vídeo curto quando dá. */
function newUsageRule(app: InstalledApp): UsageRule {
  const canShort = shortVideoTarget(app.package) !== null && variantFeatures.contentTargets;
  return { packageName: app.package, label: app.label, scope: canShort ? 'short_video' : 'app' };
}

/** O que a espera vai confirmar, em palavras. */
function describeLoosen(current: readonly UsageRule[], next: readonly UsageRule[]): string {
  const removed = current.filter((c) => !next.some((n) => n.packageName === c.packageName));
  if (removed.length > 0) {
    return `${removed.map((r) => r.label).join(', ')} volta a abrir normalmente, na hora.`;
  }
  const softened = current.find((c) =>
    next.some((n) => n.packageName === c.packageName && n.scope !== c.scope),
  );
  return softened
    ? `${softened.label} deixa de ser bloqueado inteiro: só os vídeos curtos continuam barrados.`
    : 'A regra fica mais fraca, na hora.';
}

export function UsageSection({
  installed,
  loadingApps,
}: {
  installed: InstalledApp[];
  loadingApps: boolean;
}) {
  const theme = useTheme();
  const rules = useUsageRules();
  const [picking, setPicking] = useState(false);
  const [pending, setPending] = useState<UsageRule[] | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(next: UsageRule[]) {
    setBusy(true);
    try {
      const result = await saveUsageRules(next);
      if (!result.ok) Alert.alert('Não dá pra aplicar', result.error);
    } finally {
      setBusy(false);
    }
  }

  function change(nextAppRules: AppRule[]) {
    const next = toUsageRules(nextAppRules);
    if (loosensUsageRules(rules, next)) setPending(next);
    else void save(next);
  }

  return (
    <Section
      title="Sempre bloqueado"
      count={rules.length}
      hint="Vale na hora e o tempo todo, sem tarefa e sem contrato. Tirar um app pede 10 segundos de espera."
    >
      {rules.length === 0 ? (
        <Text style={[styles.empty, { color: theme.textSecondary }]}>
          Nada aqui ainda. Ponha, por exemplo, o Instagram com só os Reels bloqueados.
        </Text>
      ) : (
        <RuleList
          rules={toAppRules(rules)}
          installed={installed}
          onChange={change}
          disabled={busy}
          showWhen={() => false}
          removeLabel="Liberar"
        />
      )}
      <View>
        <Button
          label="Adicionar app"
          variant="secondary"
          onPress={() => setPicking(true)}
          disabled={busy}
        />
      </View>

      <AppPicker
        visible={picking}
        apps={installed}
        loading={loadingApps}
        exclude={rules.map((r) => r.packageName)}
        onClose={() => setPicking(false)}
        onPick={(app) => {
          setPicking(false);
          void save([...rules, newUsageRule(app)]);
        }}
      />

      <WaitConfirm
        visible={pending !== null}
        title="Liberar mesmo?"
        message={pending ? describeLoosen(rules, pending) : ''}
        delayMs={USAGE_LOOSEN_DELAY_MS}
        confirmLabel="Liberar"
        onCancel={() => setPending(null)}
        onConfirm={() => {
          const next = pending;
          setPending(null);
          if (next) void save(next);
        }}
      />
    </Section>
  );
}

const styles = StyleSheet.create({
  empty: { fontSize: 15, lineHeight: 21, paddingVertical: Spacing.one },
});
