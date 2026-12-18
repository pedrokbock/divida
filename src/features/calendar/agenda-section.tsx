// Seção "Agenda" da aba Hoje: eventos do dia, com os de foco em destaque.
// Some quando não há evento no dia (sempre, com o NoopCalendar).
import { format } from 'date-fns';
import { StyleSheet, Text, View } from 'react-native';

import { Notice } from '@/components/notice';
import { Section } from '@/components/section';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { useTodayAgenda } from './hooks';
import type { AgendaItem } from './view';

const hhmm = (at: number) => format(at, 'HH:mm');

function AgendaRow({ item }: { item: AgendaItem }) {
  const theme = useTheme();
  const when = item.allDay ? 'Dia inteiro' : `${hhmm(item.start)}–${hhmm(item.end)}`;
  return (
    <View
      style={[
        styles.row,
        {
          backgroundColor: item.focus ? theme.warningSoft : theme.backgroundElement,
          borderColor: item.focus ? theme.warning : 'transparent',
        },
      ]}
    >
      <Text style={[styles.when, { color: theme.textSecondary }]}>{when}</Text>
      <View style={styles.body}>
        <Text style={[styles.title, { color: theme.text }]} numberOfLines={2}>
          {item.title}
        </Text>
        {item.focus ? (
          <Text style={[styles.tag, { color: theme.warning }]}>
            {item.now ? 'Foco agora' : 'Foco'}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

export function AgendaSection({ now }: { now: number }) {
  const { items, focus } = useTodayAgenda(now);
  if (items.length === 0 && focus.until === null) return null;

  return (
    <Section title="Agenda" count={items.length}>
      {focus.until !== null ? (
        focus.blocking ? (
          <Notice tone="warning" title={`Bloqueio de foco ativo até ${hhmm(focus.until)}`}>
            Evento [foco] na agenda: Reels, Shorts, TikTok e Kwai ficam trancados até o fim dele.
          </Notice>
        ) : (
          <Notice tone="info" title={`Foco até ${hhmm(focus.until)}`}>
            Sem alvo no contrato, o evento de foco não bloqueia nada.
          </Notice>
        )
      ) : null}
      {items.map((item) => (
        <AgendaRow key={item.id} item={item} />
      ))}
    </Section>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: 12,
    borderLeftWidth: 4,
  },
  when: { fontSize: 14, fontWeight: 600, minWidth: 96, fontVariant: ['tabular-nums'] },
  body: { flex: 1, gap: 2 },
  title: { fontSize: 15, fontWeight: 600 },
  tag: { fontSize: 12, fontWeight: 700, letterSpacing: 0.5 },
});
