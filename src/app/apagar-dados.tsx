// "Apagar todos os meus dados": confirmação forte (digitar APAGAR) e, na
// variante pessoal, espera de 24h entre pedir e poder apagar. Regras em
// src/features/data-wipe/wipe.ts.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, StyleSheet, Text } from 'react-native';

import { Button } from '@/components/button';
import { Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { TextField } from '@/components/text-field';
import { formatDayTime } from '@/features/contract/format';
import {
  CONFIRMATION_WORD,
  dataWipe,
  isConfirmationValid,
  type WipeStatus,
  type WipeStep,
} from '@/features/data-wipe';
import { variantFeatures } from '@/features/variant';
import { useTheme } from '@/hooks/use-theme';
import { now } from '@/lib/clock';

/** Espera da variante em horas (24 na pessoal). */
const delayHours = Math.round(variantFeatures.dataWipeDelayMs / 3_600_000);

const STEP_LABELS: Record<WipeStep, string> = {
  stopGuard: 'parar o serviço de bloqueio',
  guardFiles: 'apagar os arquivos do bloqueio',
  notifications: 'cancelar as notificações',
  database: 'apagar o banco local',
};

export default function WipeDataScreen() {
  const theme = useTheme();
  const [status, setStatus] = useState<WipeStatus | null>(null);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(() => {
    dataWipe
      .status(now())
      .then(setStatus)
      .catch((e) => console.warn('[apagar-dados] falha ao ler o pedido', e));
  }, []);
  useFocusEffect(refresh);

  async function request() {
    setBusy(true);
    try {
      setStatus(await dataWipe.request(now()));
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    setBusy(true);
    try {
      await dataWipe.cancel();
      setTyped('');
      refresh();
    } finally {
      setBusy(false);
    }
  }

  function confirmAndWipe() {
    Alert.alert(
      'Apagar tudo agora?',
      'Tarefas, histórico, área da vergonha, contrato e ajustes somem deste aparelho. Não dá pra desfazer.',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Apagar tudo', style: 'destructive', onPress: () => void wipe() },
      ],
    );
  }

  async function wipe() {
    setBusy(true);
    try {
      const result = await dataWipe.execute(typed, now());
      if (!result.ok) {
        Alert.alert('Não apagou', result.error);
        refresh();
        return;
      }
      const { failed } = result.value;
      if (failed.length > 0) {
        Alert.alert(
          'Apagou quase tudo',
          `Não deu pra ${failed.map((s) => STEP_LABELS[s]).join(', ')}. Tente de novo; se continuar, use Ajustes do Android > Apps > Dívida > Armazenamento > Limpar dados.`,
        );
        refresh();
        return;
      }
      // Estado inicial: volta pra aba Hoje, sem histórico de navegação.
      if (router.canDismiss()) router.dismissAll();
      router.replace('/(tabs)/index');
      Alert.alert('Pronto', 'Todos os seus dados foram apagados deste aparelho.');
    } catch (e) {
      console.warn('[apagar-dados] erro inesperado', e);
      Alert.alert('Erro', 'Algo deu errado ao apagar. Tente de novo.');
    } finally {
      setBusy(false);
    }
  }

  const valid = isConfirmationValid(typed);

  return (
    <Screen>
      <Notice tone="danger" title="Isto apaga tudo e não tem volta">
        Apaga do aparelho as tarefas, o histórico, a área da vergonha, o contrato, os ajustes e o
        registro do bloqueio; para o serviço de bloqueio e cancela as notificações. Nada disso
        existe fora do celular, então não há cópia pra recuperar.
      </Notice>

      {status?.kind === 'idle' ? (
        <Section
          title="Passo 1: pedir"
          hint={`Pra apagar não virar a saída do pior dia, o pedido só libera depois de ${delayHours} horas. Enquanto isso, tudo continua valendo, inclusive o bloqueio. Dá pra cancelar a qualquer momento.`}
        >
          <Button
            label={`Pedir para apagar (libera em ${delayHours}h)`}
            variant="danger"
            onPress={request}
            loading={busy}
          />
        </Section>
      ) : null}

      {status?.kind === 'waiting' ? (
        <Section title="Pedido feito" hint="Até lá, tudo continua valendo, inclusive o bloqueio.">
          <Text style={[styles.body, { color: theme.text }]}>
            Libera em {formatDayTime(status.availableAt)}.
          </Text>
          <Button label="Cancelar pedido" variant="secondary" onPress={cancel} loading={busy} />
        </Section>
      ) : null}

      {status?.kind === 'ready' ? (
        <Section title="Confirmar">
          <TextField
            label={`Digite ${CONFIRMATION_WORD} para confirmar`}
            value={typed}
            onChangeText={setTyped}
            autoCapitalize="characters"
            autoCorrect={false}
            placeholder={CONFIRMATION_WORD}
            editable={!busy}
          />
          <Button
            label="Apagar todos os meus dados"
            variant="danger"
            onPress={confirmAndWipe}
            disabled={!valid}
            loading={busy}
          />
          {/* Só na variante com espera, onde houve pedido. */}
          {variantFeatures.dataWipeDelayMs > 0 ? (
            <Button label="Cancelar pedido" variant="ghost" onPress={cancel} disabled={busy} />
          ) : null}
        </Section>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { fontSize: 16, lineHeight: 22 },
});
