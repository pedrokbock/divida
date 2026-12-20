// Ajustes > Agenda: liga e desliga a leitura da agenda do celular. Fica fora do
// index da agenda porque recompila o snapshot (importa tarefas), e o snapshot
// importa a agenda.
import { useCallback, useEffect, useState } from 'react';
import { Alert, Linking } from 'react-native';

import { SwitchRow } from '@/features/notifications/settings-ui';
import { refreshGuardSnapshot } from '@/features/tasks';

import { connectCalendar, disconnectCalendar, isCalendarConnected } from './port';

export function CalendarSettings() {
  const [connected, setConnected] = useState<boolean | null>(null);

  useEffect(() => {
    let alive = true;
    void isCalendarConnected()
      .catch(() => false)
      .then((v) => {
        if (alive) setConnected(v);
      });
    return () => {
      alive = false;
    };
  }, []);

  const change = useCallback(async (on: boolean) => {
    try {
      if (on) {
        const ok = await connectCalendar();
        setConnected(ok);
        if (!ok) {
          Alert.alert(
            'Sem acesso à agenda',
            'O Android não deu a permissão. Dá pra liberar em Configurações > Apps > Dívida > Permissões > Agenda.',
            [
              { text: 'Agora não', style: 'cancel' },
              { text: 'Abrir configurações', onPress: () => void Linking.openSettings() },
            ],
          );
          return;
        }
      } else {
        await disconnectCalendar();
        setConnected(false);
      }
      await refreshGuardSnapshot();
    } catch (e) {
      console.warn('[agenda] falha ao mudar a leitura', e);
    }
  }, []);

  if (connected === null) return null;
  return (
    <SwitchRow
      label="Ler a agenda do celular"
      hint={
        connected
          ? 'Os eventos de hoje aparecem na aba Hoje. Evento com [foco] no título tranca os vídeos curtos no horário dele.'
          : 'Mostra os eventos do dia na aba Hoje (a do Google entra se ela sincroniza com o celular). Evento com [foco] no título tranca os vídeos curtos. Só leitura.'
      }
      value={connected}
      onChange={(v) => void change(v)}
    />
  );
}
