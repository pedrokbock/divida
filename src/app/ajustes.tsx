import Constants from 'expo-constants';
import { router } from 'expo-router';
import { Linking, StyleSheet, View } from 'react-native';

import { Screen } from '@/components/screen';
import { AppText } from '@/components/ui';
import { Space } from '@/constants/theme';
import { CalendarSettings } from '@/features/calendar/settings-ui';
import { formatTime } from '@/features/notifications';
import { readStatus } from '@/features/notifications/p1-alarm';
import { getP1AlarmPort, openP1AlarmSettings } from '@/features/notifications/p1-alarm-native';
import { variantFeatures } from '@/features/variant';
import {
  ButtonRow,
  Section,
  SwitchRow,
  TimeStepper,
  useNotificationSettings,
  usePermission,
} from '@/features/notifications/settings-ui';

const REPO_URL = 'https://github.com/pedrokbock/divida';

// Ajustes: notificações, agenda, atalho pra saúde do bloqueio e "Sobre".
export default function SettingsScreen() {
  const { settings, update } = useNotificationSettings();
  const permission = usePermission();
  const version = Constants.expoConfig?.version ?? '?';
  // Lido a cada render: ao voltar dos ajustes do Android a tela se atualiza com o app ativo.
  const p1Status = readStatus(getP1AlarmPort());

  return (
    <Screen>
      <View style={styles.content}>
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
            <AppText variant="caption" color="textMuted" style={styles.loading}>
              Carregando…
            </AppText>
          )}
        </Section>

        <Section title="Tarefas">
          <ButtonRow
            label="Rotinas"
            hint="Tarefas que se repetem nos dias escolhidos (treinar, estudar). O app cria sozinho."
            onPress={() => router.push('/rotinas')}
          />
          {settings ? (
            <SwitchRow
              label="Avisos antes de vencer"
              hint="1 hora e 15 minutos antes de cada tarefa vencer."
              value={settings.taskRemindersEnabled}
              onChange={(v) => update({ taskRemindersEnabled: v })}
            />
          ) : null}
          {p1Status && !p1Status.fullScreenIntent ? (
            <ButtonRow
              label="Liberar alarme em tela cheia"
              hint="Sem isso, o aviso das tarefas P1 vira notificação comum em vez de acender a tela."
              onPress={() => openP1AlarmSettings('fullScreenIntent')}
            />
          ) : null}
        </Section>

        <Section title="Agenda">
          <CalendarSettings />
        </Section>

        <Section title="Relatório">
          <ButtonRow
            label="Relatório"
            hint="Tempo de tela, aberturas evitadas, dívidas e saúde do bloqueio, por semana ou no período do contrato."
            onPress={() => router.push('/relatorio')}
          />
        </Section>

        <Section title="Bloqueio">
          <ButtonRow
            label="Saúde do bloqueio"
            hint="Passo a passo das permissões e da bateria, estado do serviço e períodos desligados."
            onPress={() => router.push('/saude')}
          />
        </Section>

        <Section title="Dados">
          <ButtonRow
            label="Backup"
            hint="Exportar os dados num arquivo JSON ou restaurar num aparelho novo."
            onPress={() => router.push('/backup')}
          />
          <ButtonRow
            label="Apagar todos os meus dados"
            hint={
              variantFeatures.dataWipeDelayMs > 0
                ? 'Tudo fica só neste aparelho. Pedir libera a exclusão depois de 24h.'
                : 'Tudo fica só neste aparelho. Apaga tarefas, contrato, histórico e ajustes.'
            }
            onPress={() => router.push('/apagar-dados')}
          />
        </Section>

        <Section title="Sobre">
          <ButtonRow
            label="Código no GitHub"
            hint="github.com/pedrokbock/divida"
            onPress={() => void Linking.openURL(REPO_URL)}
          />
          <AppText variant="caption" color="textMuted" style={styles.version}>
            Dívida, versão {version}
          </AppText>
        </Section>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: Space.s6 },
  loading: { padding: Space.s4 },
  version: { padding: Space.s4 },
});
