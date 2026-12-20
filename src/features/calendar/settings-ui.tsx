// Ajustes > Agenda: liga e desliga a leitura da agenda do celular e, em separado,
// a escrita das tarefas num calendário "Dívida". Fica fora do
// index da agenda porque recompila o snapshot (importa tarefas), e o snapshot
// importa a agenda.
import { useCallback, useEffect, useState } from 'react';
import { Alert, Linking } from 'react-native';

import { SwitchRow } from '@/features/notifications/settings-ui';
import { refreshGuardSnapshot } from '@/features/tasks';

import {
  connectCalendar,
  connectCalendarWrite,
  disconnectCalendar,
  disconnectCalendarWrite,
  isCalendarConnected,
  isWriteConnected,
} from './port';

function noPermissionAlert(): void {
  Alert.alert(
    'Sem acesso à agenda',
    'O Android não deu a permissão. Dá pra liberar em Configurações > Apps > Dívida > Permissões > Agenda.',
    [
      { text: 'Agora não', style: 'cancel' },
      { text: 'Abrir configurações', onPress: () => void Linking.openSettings() },
    ],
  );
}

function CalendarReadSetting() {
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
          noPermissionAlert();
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
          : 'Mostra os eventos do dia na aba Hoje (a do Google entra se ela sincroniza com o celular). Evento com [foco] no título tranca os vídeos curtos. As tarefas que o app escreve (opção abaixo) não entram aqui.'
      }
      value={connected}
      onChange={(v) => void change(v)}
    />
  );
}

function CalendarWriteSetting() {
  const [on, setOn] = useState<boolean | null>(null);

  useEffect(() => {
    let alive = true;
    void isWriteConnected()
      .catch(() => false)
      .then((v) => {
        if (alive) setOn(v);
      });
    return () => {
      alive = false;
    };
  }, []);

  const change = useCallback(async (value: boolean) => {
    try {
      if (value) {
        const ok = await connectCalendarWrite();
        setOn(ok);
        if (!ok) noPermissionAlert();
      } else {
        await disconnectCalendarWrite();
        setOn(false);
      }
    } catch (e) {
      console.warn('[agenda] falha ao mudar a escrita', e);
    }
  }, []);

  if (on === null) return null;
  return (
    <SwitchRow
      label="Escrever as tarefas na agenda"
      hint={
        on
          ? 'As tarefas com prazo viram eventos no calendário "Dívida" (liga e desliga no Google Agenda). Concluída ganha ✓; arquivada ou apagada some. Apagar o calendário no Google Agenda não apaga as tarefas: elas continuam aqui, e os eventos voltam na próxima mudança.'
          : 'Cria um calendário "Dívida" no celular e põe nele as tarefas com prazo (o fim do evento é o prazo). O app nunca escreve nos seus outros calendários. Desligar não apaga os eventos que já foram escritos.'
      }
      value={on}
      onChange={(v) => void change(v)}
    />
  );
}

export function CalendarSettings() {
  return (
    <>
      <CalendarReadSetting />
      <CalendarWriteSetting />
    </>
  );
}
