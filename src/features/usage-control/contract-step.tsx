// Passo "isso vira contrato de 21 dias": o texto e o botão de confirmação explícita,
// usado quando o primeiro limite (ou a lista da dívida) cria o contrato.
import { StyleSheet, View } from 'react-native';

import { AppText, Button } from '@/components/ui';
import { Space } from '@/constants/theme';
import { CONTRACT_LOCK_MS, type AppRule } from '@/core/rules-engine';
import { formatDay } from '@/features/contract/format';
import { useTheme } from '@/hooks/use-theme';
import { now } from '@/lib/clock';

/** "Instagram, TikTok e Kwai". */
export function describeDebtList(rules: readonly { label: string }[]): string {
  const labels = rules.map((r) => r.label);
  if (labels.length === 0) return 'os vídeos curtos';
  if (labels.length === 1) return labels[0];
  return `${labels.slice(0, -1).join(', ')} e ${labels[labels.length - 1]}`;
}

function Bullet({ text }: { text: string }) {
  const theme = useTheme();
  return (
    <View style={styles.bullet}>
      <View style={[styles.dot, { backgroundColor: theme.primary }]} />
      <AppText variant="body" style={styles.flex}>
        {text}
      </AppText>
    </View>
  );
}

export function ContractStepBody({
  debtRules,
  busy,
  error,
  confirmLabel = 'Assinar contrato de 21 dias',
  onConfirm,
  onBack,
}: {
  /** Regras da dívida que entram no contrato. */
  debtRules: readonly AppRule[];
  busy: boolean;
  error: string | null;
  confirmLabel?: string;
  onConfirm: () => void;
  onBack: () => void;
}) {
  return (
    <View style={styles.stack}>
      <AppText>
        Isso vira um contrato: as regras ficam travadas por{' '}
        <AppText variant="bodyStrong">21 dias</AppText>, até {formatDay(now() + CONTRACT_LOCK_MS)}.
      </AppText>
      <View style={styles.stack}>
        <Bullet text="Endurecer vale na hora: pôr limite, diminuir o tempo, bloquear mais." />
        <Bullet text="Afrouxar espera: tirar um limite ou aumentar o tempo só vale depois dos 21 dias, com mais 24 horas de espera." />
        <Bullet
          text={`Liga também a dívida: com tarefa atrasada, ${describeDebtList(debtRules)} ficam trancados até você concluir ou arquivar.`}
        />
      </View>
      <AppText variant="caption" color="textMuted">
        Quer testar? Escolha um limite que você aguenta manter por 21 dias.
      </AppText>
      {error ? (
        <AppText variant="caption" color="danger">
          {error}
        </AppText>
      ) : null}
      <Button label={confirmLabel} fullWidth loading={busy} onPress={onConfirm} />
      <Button label="Voltar" variant="secondary" fullWidth disabled={busy} onPress={onBack} />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: Space.s3, paddingBottom: Space.s2 },
  flex: { flex: 1 },
  bullet: { flexDirection: 'row', alignItems: 'flex-start', gap: Space.s3 },
  dot: { width: 8, height: 8, borderRadius: 4, marginTop: 8 },
});
