import Constants from 'expo-constants';
import { router } from 'expo-router';
import { Linking, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { formatTime } from '@/features/notifications';
import {
  ButtonRow,
  Section,
  SwitchRow,
  TimeStepper,
  useNotificationSettings,
  usePermission,
} from '@/features/notifications/settings-ui';

const REPO_URL = 'https://github.com/pedrokbock/divida';

// Ajustes: notificações, atalho pras permissões do bloqueio e "Sobre".
export default function SettingsScreen() {
  const { settings, update } = useNotificationSettings();
  const permission = usePermission();
  const version = Constants.expoConfig?.version ?? '?';

  return (
    <ThemedView style={styles.flex}>
      <SafeAreaView style={styles.flex} edges={['top']}>
        <ScrollView contentContainerStyle={styles.content}>
          <ThemedText type="subtitle">Ajustes</ThemedText>

          {permission.state && permission.state !== 'granted' ? (
            <Section title="Permissão">
              <ButtonRow
                label="Permitir notificações"
                hint="Sem isso, nem o lembrete de manhã nem os avisos antes de vencer aparecem."
                onPress={() => void permission.request()}
              />
            </Section>
          ) : null}

          <Section title="Planejar o dia">
            {settings ? (
              <>
                <SwitchRow
                  label="Notificação de manhã"
                  hint={`Todo dia às ${formatTime(settings.morningHour, settings.morningMinute)}: quais tarefas você promete hoje?`}
                  value={settings.morningEnabled}
                  onChange={(v) => update({ morningEnabled: v })}
                />
                <TimeStepper
                  hour={settings.morningHour}
                  minute={settings.morningMinute}
                  disabled={!settings.morningEnabled}
                  onChange={(h, m) => update({ morningHour: h, morningMinute: m })}
                />
              </>
            ) : (
              <ThemedText type="small" themeColor="textSecondary" style={styles.loading}>
                Carregando…
              </ThemedText>
            )}
          </Section>

          <Section title="Tarefas">
            {settings ? (
              <SwitchRow
                label="Avisos antes de vencer"
                hint="1 hora e 15 minutos antes de cada tarefa vencer."
                value={settings.taskRemindersEnabled}
                onChange={(v) => update({ taskRemindersEnabled: v })}
              />
            ) : null}
          </Section>

          <Section title="Bloqueio">
            <ButtonRow
              label="Permissões do bloqueio"
              hint="Uso do aparelho, acessibilidade e o resto que o bloqueio precisa."
              onPress={() => router.push('/permissoes')}
            />
          </Section>

          <Section title="Sobre">
            <ButtonRow
              label="Código no GitHub"
              hint="github.com/pedrokbock/divida"
              onPress={() => void Linking.openURL(REPO_URL)}
            />
            <ThemedText type="small" themeColor="textSecondary" style={styles.version}>
              Dívida, versão {version}
            </ThemedText>
          </Section>
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: {
    gap: Spacing.four,
    padding: Spacing.three,
    paddingBottom: BottomTabInset + Spacing.four,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  loading: { paddingVertical: Spacing.three },
  version: { paddingVertical: Spacing.three },
});
