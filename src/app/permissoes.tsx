import type { PermissionKind } from 'focus-guard';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { Notice } from '@/components/notice';
import { Screen } from '@/components/screen';
import { Section } from '@/components/section';
import { Spacing } from '@/constants/theme';
import { getDeviceInfoSafe } from '@/features/guard/device-info';
import { guardNative } from '@/features/guard/native';
import { PERMISSION_KEYS, useGuardStatus } from '@/hooks/use-guard-status';
import { useTheme } from '@/hooks/use-theme';

const PERMISSION_INFO: Record<PermissionKind, { title: string; why: string }> = {
  usageAccess: {
    title: 'Acesso ao uso',
    why: 'Deixa o Dívida saber qual app está na frente, pra bloquear TikTok e Kwai quando houver tarefa atrasada.',
  },
  overlay: {
    title: 'Sobrepor a outros apps',
    why: 'Permite abrir a tela de bloqueio por cima do app bloqueado.',
  },
  batteryOptimization: {
    title: 'Bateria sem otimização',
    why: 'Impede que o Android (principalmente o Samsung) mate o serviço de bloqueio em segundo plano.',
  },
  notifications: {
    title: 'Notificações',
    why: 'Mostra a notificação fixa do serviço de bloqueio e os lembretes antes de uma tarefa vencer.',
  },
  accessibility: {
    title: 'Acessibilidade',
    why: 'Lê a tela do Instagram e do YouTube pra bloquear só Reels e Shorts, deixando feed, direct e o resto livres.',
  },
};

/** Espera curta antes de reler o estado do serviço (ele sobe e desce em segundo plano). */
const SERVICE_REFRESH_DELAY_MS = 600;

export default function PermissionsScreen() {
  const theme = useTheme();
  const guard = useGuardStatus();
  const [foreground, setForeground] = useState<string | null | undefined>(undefined);
  const device = getDeviceInfoSafe();

  const allGranted = guard.available && guard.missing.length === 0;

  function toggleService() {
    if (guard.serviceRunning) guardNative.stopService();
    else guardNative.startService();
    guard.refresh();
    setTimeout(guard.refresh, SERVICE_REFRESH_DELAY_MS);
  }

  return (
    <Screen>
      {!guard.available ? (
        <Notice tone="danger" title="Módulo de bloqueio indisponível">
          O módulo nativo focus-guard não foi encontrado neste build (web, testes ou build antigo).
          Instale o development build mais recente com npm run android. Enquanto isso, nada é
          bloqueado e os status abaixo aparecem como faltando.
        </Notice>
      ) : allGranted ? (
        <Notice tone="success" title="Todas as permissões concedidas">
          O bloqueio tem o que precisa. Confira só se o serviço está rodando.
        </Notice>
      ) : (
        <Notice tone="warning" title="O bloqueio precisa destas permissões">
          {`Faltam ${guard.missing.length} de ${PERMISSION_KEYS.length}. Toque em cada uma pra abrir o ajuste do Android; ao voltar, o status se atualiza sozinho.`}
        </Notice>
      )}

      <Section title="Permissões">
        {PERMISSION_KEYS.map(({ kind, key }) => {
          const granted = guard.permissions[key];
          const info = PERMISSION_INFO[kind];
          return (
            <View
              key={kind}
              style={[
                styles.card,
                {
                  backgroundColor: theme.backgroundElement,
                  borderLeftColor: granted ? theme.success : theme.warning,
                },
              ]}
            >
              <View style={styles.cardHeader}>
                <Text style={[styles.cardTitle, { color: theme.text }]}>{info.title}</Text>
                <Text style={[styles.status, { color: granted ? theme.success : theme.warning }]}>
                  {granted ? '✓ Concedida' : 'Falta'}
                </Text>
              </View>
              <Text style={[styles.why, { color: theme.textSecondary }]}>{info.why}</Text>
              <Button
                label={granted ? 'Abrir ajuste' : 'Conceder'}
                variant={granted ? 'ghost' : 'secondary'}
                onPress={() => guardNative.openPermissionSettings(kind)}
                disabled={!guard.available}
              />
            </View>
          );
        })}
      </Section>

      <Section
        title="Serviço de bloqueio"
        hint="Roda em segundo plano com uma notificação fixa e aplica o bloqueio mesmo com o app fechado."
      >
        <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
          <View style={styles.cardHeader}>
            <Text style={[styles.cardTitle, { color: theme.text }]}>Estado</Text>
            <Text
              style={[
                styles.status,
                { color: guard.serviceRunning ? theme.success : theme.danger },
              ]}
            >
              {guard.serviceRunning ? 'Rodando' : 'Parado'}
            </Text>
          </View>
          <Button
            label={guard.serviceRunning ? 'Parar serviço' : 'Iniciar serviço'}
            variant={guard.serviceRunning ? 'secondary' : 'primary'}
            onPress={toggleService}
            disabled={!guard.available}
          />
          <Button label="Atualizar status" variant="ghost" onPress={guard.refresh} />
        </View>
      </Section>

      <Section
        title="Teste"
        hint="Com o Acesso ao uso concedido, deve mostrar o pacote do próprio Dívida (ele está na frente agora)."
      >
        <View style={[styles.card, { backgroundColor: theme.backgroundElement }]}>
          <Button
            label="Qual app está na frente?"
            variant="secondary"
            onPress={() => setForeground(guardNative.getForegroundApp())}
            disabled={!guard.available}
          />
          {foreground !== undefined ? (
            <Text selectable style={[styles.result, { color: theme.text }]}>
              {foreground ?? 'Nenhum app detectado (falta o Acesso ao uso?)'}
            </Text>
          ) : null}
        </View>
      </Section>

      <Text style={[styles.device, { color: theme.textSecondary }]}>
        {device.ok
          ? `Aparelho: ${device.info.manufacturer} ${device.info.model}, Android ${device.info.release} (API ${device.info.sdk})`
          : 'Aparelho: informação indisponível'}
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: Spacing.three,
    borderRadius: 12,
    borderLeftWidth: 4,
    borderLeftColor: 'transparent',
    gap: Spacing.two,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.two,
  },
  cardTitle: { fontSize: 16, fontWeight: 700, flex: 1 },
  status: { fontSize: 14, fontWeight: 700 },
  why: { fontSize: 14, lineHeight: 20 },
  result: { fontSize: 14, fontFamily: 'monospace' },
  device: { fontSize: 12, textAlign: 'center' },
});
