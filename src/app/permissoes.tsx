import { router, Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { DisplayFont, Spacing } from '@/constants/theme';
import { guardNative } from '@/features/guard/native';
import { describeDevice, permissionGuide } from '@/features/guard/permission-guide';
import { currentDevice, nextMissing } from '@/features/guard/permission-prompt';
import { PERMISSION_KEYS, useGuardStatus } from '@/hooks/use-guard-status';
import { useTheme } from '@/hooks/use-theme';
import type { PermissionKind } from 'focus-guard';

const ORDER: PermissionKind[] = PERMISSION_KEYS.map((p) => p.kind);

// Assistente de permissões: uma por vez, com o passo a passo do aparelho.
// Abre sozinho ao iniciar o app quando falta alguma (ver (tabs)/_layout.tsx) e
// pela faixa do topo das abas. Ao voltar dos ajustes do Android, o status se
// relê sozinho e o assistente passa pra próxima.
export default function PermissionsWizard() {
  const theme = useTheme();
  const guard = useGuardStatus();
  const device = currentDevice();
  const [skipped, setSkipped] = useState<PermissionKind[]>([]);

  const current = nextMissing(ORDER, guard.missing, skipped);
  const allGranted = guard.available && guard.missing.length === 0;
  const done = ORDER.length - guard.missing.length;

  // Tudo concedido: liga o serviço, que antes não tinha como rodar.
  useEffect(() => {
    if (allGranted && !guard.serviceRunning) {
      guardNative.startService();
      const timer = setTimeout(guard.refresh, 600);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [allGranted, guard.serviceRunning, guard.refresh]);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  if (!guard.available) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Permissões' }} />
        <Notice tone="danger" title="Bloqueio indisponível neste build">
          O módulo nativo não existe aqui (web, testes ou build antigo). Instale o development build
          mais recente pra configurar as permissões.
        </Notice>
        <Button label="Fechar" variant="secondary" onPress={close} />
      </Screen>
    );
  }

  if (!current) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Permissões' }} />
        {allGranted ? (
          <>
            <Text accessibilityRole="header" style={[styles.big, { color: theme.text }]}>
              Tudo pronto
            </Text>
            <Text style={[styles.body, { color: theme.textSecondary }]}>
              {guard.serviceRunning
                ? 'O bloqueio está ligado e roda mesmo com o app fechado.'
                : 'Ligando o serviço de bloqueio…'}
            </Text>
            <Button label="Começar" onPress={close} />
          </>
        ) : (
          <>
            <Text accessibilityRole="header" style={[styles.big, { color: theme.text }]}>
              {guard.missing.length === 1
                ? 'Ficou 1 pra depois'
                : `Ficaram ${guard.missing.length} pra depois`}
            </Text>
            <Text style={[styles.body, { color: theme.textSecondary }]}>
              Enquanto faltar, a faixa amarela fica no topo das abas e parte do bloqueio não
              funciona.
            </Text>
            <Button label="Continuar configurando" onPress={() => setSkipped([])} />
            <Button label="Fechar" variant="ghost" onPress={close} />
          </>
        )}
      </Screen>
    );
  }

  const guide = permissionGuide(current, device);
  const step = ORDER.indexOf(current) + 1;

  return (
    <Screen
      footer={
        <View style={styles.footer}>
          <Button
            label="Abrir ajuste do Android"
            onPress={() => guardNative.openPermissionSettings(current)}
          />
          <Button
            label="Deixar pra depois"
            variant="ghost"
            onPress={() => setSkipped((s) => [...s, current])}
          />
        </View>
      }
    >
      <Stack.Screen options={{ title: 'Permissões' }} />

      <View style={styles.progressRow}>
        <Text style={[styles.progress, { color: theme.textSecondary }]}>
          {`Passo ${step} de ${ORDER.length} · ${done} ${done === 1 ? 'feito' : 'feitos'}`}
        </Text>
        <Text style={[styles.progress, { color: theme.textSecondary }]}>
          {describeDevice(device)}
        </Text>
      </View>
      <View style={[styles.track, { backgroundColor: theme.backgroundElement }]}>
        <View
          style={[
            styles.fill,
            { backgroundColor: theme.primary, width: `${(done / ORDER.length) * 100}%` },
          ]}
        />
      </View>

      <Text accessibilityRole="header" style={[styles.big, { color: theme.text }]}>
        {guide.title}
      </Text>
      <Text style={[styles.body, { color: theme.textSecondary }]}>{guide.why}</Text>

      <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
        <Text style={[styles.cardTitle, { color: theme.text }]}>
          Toque no botão abaixo e depois:
        </Text>
        {guide.steps.map((text, i) => (
          <View key={text} style={styles.stepRow}>
            <View style={[styles.stepNum, { backgroundColor: theme.primary }]}>
              <Text style={[styles.stepNumText, { color: theme.onPrimary }]}>{i + 1}</Text>
            </View>
            <Text style={[styles.stepText, { color: theme.text }]}>{text}</Text>
          </View>
        ))}
      </View>

      {guide.tip ? (
        <Notice tone="warning" title="Neste aparelho">
          {guide.tip}
        </Notice>
      ) : null}

      <Text style={[styles.small, { color: theme.textSecondary }]}>
        Os nomes dos menus podem mudar um pouco conforme a versão do sistema.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  progressRow: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.two },
  progress: { fontSize: 13, fontWeight: 600 },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  big: { fontSize: 28, fontFamily: DisplayFont.bold, lineHeight: 34, letterSpacing: -0.5 },
  body: { fontSize: 16, lineHeight: 23 },
  card: { padding: Spacing.three, borderRadius: 16, gap: Spacing.three },
  cardTitle: { fontSize: 15, fontWeight: 700 },
  stepRow: { flexDirection: 'row', gap: Spacing.two, alignItems: 'flex-start' },
  stepNum: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumText: { fontSize: 13, fontWeight: 800 },
  stepText: { flex: 1, fontSize: 15, lineHeight: 22 },
  small: { fontSize: 12, textAlign: 'center' },
  footer: { gap: Spacing.two },
});
