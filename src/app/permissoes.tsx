import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { DisplayFont, Spacing } from '@/constants/theme';
import { guardNative } from '@/features/guard/native';
import { describeDevice, permissionGuide } from '@/features/guard/permission-guide';
import { currentDevice, nextMissing } from '@/features/guard/permission-prompt';
import { settlePermissionRequest } from '@/features/permissions';
import { PathIllustration } from '@/features/permissions/path-illustration';
import {
  newlyGranted,
  parseFeatureParam,
  parseKindsParam,
  requestContext,
} from '@/features/permissions/requirements';
import { PERMISSION_KEYS, useGuardStatus } from '@/hooks/use-guard-status';
import { useTheme } from '@/hooks/use-theme';
import type { PermissionKind } from 'focus-guard';

const ORDER: PermissionKind[] = PERMISSION_KEYS.map((p) => p.kind);
const CLOSE_AFTER_GRANT_MS = 1400;

// Guia "Como ativar". Dois usos:
//  - Pedido na hora (params `kinds` e `feature`, vindos de requirePermission ou do
//    aviso ao abrir o app): só as permissões pedidas, com o motivo do recurso.
//    Quando todas estão concedidas, resolve o pedido (true) e fecha sozinho.
//  - Sem params (faixa das abas, tela de saúde): todas as permissões, uma por vez.
// Ao voltar dos ajustes do Android, o status se relê sozinho (useGuardStatus) e o
// passo é marcado como feito.
export default function PermissionsGuide() {
  const theme = useTheme();
  const guard = useGuardStatus();
  const params = useLocalSearchParams<{ kinds?: string; feature?: string }>();
  const device = useMemo(currentDevice, []);
  const [skipped, setSkipped] = useState<PermissionKind[]>([]);

  const requested = parseKindsParam(params.kinds).filter((k) => ORDER.includes(k));
  const focused = requested.length > 0;
  const scope = focused ? requested : ORDER;
  const context = requestContext(parseFeatureParam(params.feature));

  const missingInScope = guard.missing.filter((k) => scope.includes(k));
  const current = nextMissing(scope, guard.missing, skipped);
  const allGranted = guard.available && guard.missing.length === 0;
  const scopeDone = guard.available && missingInScope.length === 0;
  const done = scope.length - missingInScope.length;

  // Feedback: o que passou de faltando a concedido desde que a tela abriu.
  // (Ajuste durante o render: padrão do React pra estado que depende de outro valor.)
  const [seenMissing, setSeenMissing] = useState(guard.missing);
  const [grantedNow, setGrantedNow] = useState<PermissionKind[]>([]);
  if (seenMissing.join() !== guard.missing.join()) {
    const gained = newlyGranted(seenMissing, guard.missing);
    setSeenMissing(guard.missing);
    if (gained.length > 0) setGrantedNow((list) => [...list, ...gained]);
  }
  const lastGranted = grantedNow.length > 0 ? grantedNow[grantedNow.length - 1] : null;

  // Pedido na hora: o que foi pedido está concedido, avisa quem pediu e fecha.
  useEffect(() => {
    if (!focused || !scopeDone) return undefined;
    settlePermissionRequest(true);
    const timer = setTimeout(close, CLOSE_AFTER_GRANT_MS);
    return () => clearTimeout(timer);
  }, [focused, scopeDone]);

  // Fechou sem terminar (voltar, fechar, "Agora não"): quem pediu recebe false.
  useEffect(() => () => settlePermissionRequest(false), []);

  // Tudo concedido: liga o serviço, que antes não tinha como rodar.
  useEffect(() => {
    if (allGranted && !guard.serviceRunning) {
      guardNative.startService();
      const timer = setTimeout(guard.refresh, 600);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [allGranted, guard.serviceRunning, guard.refresh]);

  function close() {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }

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
        {scopeDone ? (
          <>
            <Notice tone="success" title="Pronto">
              {focused
                ? lastGranted
                  ? `${permissionGuide(lastGranted, device).title} ativada. Já dá pra continuar.`
                  : 'As permissões já estão ativadas. Já dá pra continuar.'
                : guard.serviceRunning
                  ? 'Tudo ativado. O bloqueio está ligado e roda mesmo com o app fechado.'
                  : 'Tudo ativado. Ligando o serviço de bloqueio…'}
            </Notice>
            <Button label={focused ? 'Continuar' : 'Começar'} onPress={close} />
          </>
        ) : (
          <>
            <Text accessibilityRole="header" style={[styles.big, { color: theme.text }]}>
              {missingInScope.length === 1
                ? 'Ficou 1 pra depois'
                : `Ficaram ${missingInScope.length} pra depois`}
            </Text>
            <Text style={[styles.body, { color: theme.textSecondary }]}>
              {focused
                ? 'Sem elas, esse recurso não liga.'
                : 'Enquanto faltar, a faixa amarela fica no topo das abas e parte do bloqueio não funciona.'}
            </Text>
            <Button label="Continuar configurando" onPress={() => setSkipped([])} />
            <Button label="Fechar" variant="ghost" onPress={close} />
          </>
        )}
      </Screen>
    );
  }

  const guide = permissionGuide(current, device);
  const step = scope.indexOf(current) + 1;

  return (
    <Screen
      footer={
        <View style={styles.footer}>
          <Button
            label={guide.opensExact ? 'Abrir a tela do Android' : 'Abrir Acessibilidade'}
            onPress={() => guardNative.openPermissionSettings(current)}
          />
          <Button
            label={focused ? 'Agora não' : 'Deixar pra depois'}
            variant="ghost"
            onPress={() => (focused ? close() : setSkipped((s) => [...s, current]))}
          />
        </View>
      }
    >
      <Stack.Screen options={{ title: 'Como ativar' }} />

      {lastGranted && lastGranted !== current ? (
        <Notice tone="success" title="Feito">
          {`${permissionGuide(lastGranted, device).title} ativada.`}
        </Notice>
      ) : null}

      {context ? (
        <Text style={[styles.context, { color: theme.textSecondary }]}>{context}</Text>
      ) : null}

      <View style={styles.progressRow}>
        <Text style={[styles.progress, { color: theme.textSecondary }]}>
          {scope.length > 1
            ? `Passo ${step} de ${scope.length} · ${done} ${done === 1 ? 'feito' : 'feitos'}`
            : 'Falta 1 passo'}
        </Text>
        <Text style={[styles.progress, { color: theme.textSecondary }]}>
          {describeDevice(device)}
        </Text>
      </View>
      <View style={[styles.track, { backgroundColor: theme.backgroundElement }]}>
        <View
          style={[
            styles.fill,
            { backgroundColor: theme.primary, width: `${(done / scope.length) * 100}%` },
          ]}
        />
      </View>

      {scope.length > 1 ? (
        <View style={styles.chips}>
          {scope.map((kind) => {
            const ok = !guard.missing.includes(kind);
            return (
              <View
                key={kind}
                accessible
                accessibilityLabel={`${permissionGuide(kind, device).title}: ${ok ? 'feito' : 'falta'}`}
                style={[
                  styles.chip,
                  {
                    backgroundColor: ok ? theme.successSoft : theme.backgroundElement,
                    borderColor: kind === current ? theme.primary : 'transparent',
                  },
                ]}
              >
                <Text
                  style={[styles.chipText, { color: ok ? theme.success : theme.textSecondary }]}
                >
                  {`${ok ? '✓ ' : ''}${permissionGuide(kind, device).title}`}
                </Text>
              </View>
            );
          })}
        </View>
      ) : null}

      <Text accessibilityRole="header" style={[styles.big, { color: theme.text }]}>
        {guide.title}
      </Text>
      <Text style={[styles.body, { color: theme.textSecondary }]}>{guide.why}</Text>

      <Text style={[styles.cardTitle, { color: theme.text }]}>Onde fica</Text>
      <PathIllustration trail={guide.trail} granted={false} />

      <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
        <Text style={[styles.cardTitle, { color: theme.text }]}>
          {guide.opensExact
            ? 'Toque no botão abaixo e depois:'
            : 'O Android não abre direto neste item. Toque no botão abaixo e depois:'}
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
        Ao voltar pro Dívida, o passo é marcado sozinho. Os nomes dos menus podem mudar um pouco
        conforme a versão do sistema. Nada sai do seu celular.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  context: { fontSize: 15, lineHeight: 21 },
  progressRow: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.two },
  progress: { fontSize: 13, fontWeight: 600 },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: { paddingVertical: 6, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1.5 },
  chipText: { fontSize: 13, fontWeight: 600 },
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
