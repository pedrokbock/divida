import { Link } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import {
  ALL_APP_TARGETS,
  ALL_CONTENT_TARGETS,
  type Contract,
  type ContractChange,
} from '@/core/rules-engine';
import { applyContractChange, previewContractChange, useContractState } from '@/features/contract';
import {
  describePlannedChange,
  describeTargets,
  formatDay,
  formatDayTime,
} from '@/features/contract/format';
import { hasAnyTarget, sameTargets } from '@/features/contract/mapping';
import { TargetList } from '@/features/contract/target-list';
import { variantFeatures } from '@/features/variant';
import { useTheme } from '@/hooks/use-theme';
import { now } from '@/lib/clock';

// Dono: agente do contrato.

const ALL_TARGETS: ContractChange = {
  apps: [...ALL_APP_TARGETS],
  // Variante loja: sem Accessibility, então Reels e Shorts nem aparecem.
  content: variantFeatures.contentTargets ? [...ALL_CONTENT_TARGETS] : [],
};

function selectionOf(c: Contract | null): ContractChange {
  return c ? { apps: [...c.apps], content: [...c.content] } : ALL_TARGETS;
}

export default function ContractScreen() {
  const { active, scheduled } = useContractState();
  const [selection, setSelection] = useState<ContractChange>(() => selectionOf(active));
  const [busy, setBusy] = useState(false);

  // Quando o contrato ativo muda (assinou, endureceu, afrouxamento passou a valer),
  // a seleção volta a mostrar o que vale.
  // (Ajuste durante o render: padrão do React pra estado que depende de outro valor.)
  const activeId = active?.id ?? null;
  const [shownActiveId, setShownActiveId] = useState(activeId);
  if (shownActiveId !== activeId) {
    setShownActiveId(activeId);
    setSelection(selectionOf(active));
  }

  const changed = active ? !sameTargets(selection, active) : true;
  // Voltar aos alvos atuais com um afrouxamento pendente = cancelar o afrouxamento
  // (conta como endurecer). Repetir o pedido já agendado só reiniciaria a espera.
  const cancelsScheduled = active !== null && !changed && scheduled !== null;
  const repeatsScheduled = scheduled !== null && sameTargets(selection, scheduled);
  const canSubmit =
    !busy && !repeatsScheduled && (active ? changed || cancelsScheduled : hasAnyTarget(selection));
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

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['top']}>
        <ScrollView contentContainerStyle={styles.content}>
          <ThemedText type="subtitle">Contrato</ThemedText>

          {active ? (
            <ActiveSection active={active} scheduled={scheduled} />
          ) : (
            <ThemedText themeColor="textSecondary">
              O contrato diz o que fica bloqueado quando houver tarefa atrasada. Assine num dia bom:
              depois de assinado, ele fica travado por 21 dias. Endurecer vale na hora; afrouxar só
              depois da trava e com espera de 24h. Sem contrato, nada é bloqueado.
            </ThemedText>
          )}

          <ThemedText type="smallBold">{active ? 'Editar alvos' : 'Alvos'}</ThemedText>
          <TargetList selection={selection} onChange={setSelection} disabled={busy} />

          <PrimaryButton label={buttonLabel} onPress={submit} disabled={!canSubmit} busy={busy} />

          <ThemedText type="small" themeColor="textSecondary">
            {variantFeatures.contentTargets
              ? 'Reels e Shorts só são bloqueados com o serviço de Acessibilidade do Dívida ligado. TikTok e Kwai são bloqueados inteiros.'
              : 'TikTok e Kwai são bloqueados inteiros.'}{' '}
            <Link href="/permissoes">
              <ThemedText type="linkPrimary">Ver permissões</ThemedText>
            </Link>
          </ThemedText>
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

function ActiveSection({ active, scheduled }: { active: Contract; scheduled: Contract | null }) {
  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      <ThemedText type="smallBold">Alvos atuais</ThemedText>
      <ThemedText>{describeTargets(active)}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        Travado até {formatDay(active.lockedUntil)}
      </ThemedText>
      {scheduled ? (
        <>
          <ThemedText type="smallBold" style={styles.scheduledTitle}>
            Afrouxamento agendado
          </ThemedText>
          <ThemedText>{describeTargets(scheduled)}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Vale em {formatDayTime(scheduled.effectiveAt)}
          </ThemedText>
        </>
      ) : null}
    </ThemedView>
  );
}

function PrimaryButton({
  label,
  onPress,
  disabled,
  busy,
}: {
  label: string;
  onPress: () => void;
  disabled: boolean;
  busy: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled, busy }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: theme.text, opacity: disabled ? 0.4 : pressed ? 0.7 : 1 },
      ]}
    >
      {busy ? (
        <ActivityIndicator color={theme.background} />
      ) : (
        <ThemedText style={{ color: theme.background }} type="smallBold">
          {label}
        </ThemedText>
      )}
    </Pressable>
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
  flex: { flex: 1 },
  content: {
    padding: Spacing.four,
    paddingBottom: BottomTabInset + Spacing.four,
    gap: Spacing.three,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  card: { borderRadius: Spacing.three, padding: Spacing.three, gap: Spacing.one },
  scheduledTitle: { marginTop: Spacing.two },
  button: {
    borderRadius: Spacing.three,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.three,
  },
});
